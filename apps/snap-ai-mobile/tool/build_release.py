"""Build a locally signed private-beta Android App Bundle, never upload it."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from urllib.parse import urlsplit

SOURCE = Path(__file__).resolve().parents[1]
ROOT = SOURCE.parents[1]
KEYS = ("SNAP_KEYSTORE", "SNAP_STORE_PASSWORD", "SNAP_KEY_ALIAS", "SNAP_KEY_PASSWORD")

def validate_origin(origin):
    u = urlsplit(origin)
    if (u.scheme != "https" or not u.hostname or u.username or u.password
            or u.path or u.query or u.fragment or origin != f"https://{u.netloc}"
            or re.search(r"[\s\\]", origin) or u.hostname.lower() in ("localhost", "127.0.0.1", "::1")):
        raise ValueError("Set an exact private HTTPS origin without a path or credentials.")
    return origin

def main():
    env = os.environ.copy()
    try:
        origin = validate_origin(env.get("SNAP_HTTPS_ORIGIN", ""))
    except ValueError as e:
        sys.exit(str(e))
    if any(not env.get(k, "").strip() for k in KEYS):
        sys.exit("Set all four local signing environment variables. Never commit signing secrets.")
    key = Path(env["SNAP_KEYSTORE"]).expanduser().resolve(strict=True)
    if not key.is_file() or key == ROOT or ROOT in key.parents:
        sys.exit("Keep your keystore outside the repository.")
    env["SNAP_KEYSTORE"] = str(key)
    for tool in ("flutter", "jarsigner", "keytool"):
        if not shutil.which(tool):
            sys.exit(f"{tool} is required.")
    output = ROOT / "snap-release"
    if output.exists():
        sys.exit("Move the previous snap-release output before building another release.")
    subprocess.run([sys.executable, str(SOURCE / "tool/prepare_android.py")], check=True)
    target = SOURCE / ".mobile-build"
    subprocess.run(["flutter", "pub", "get"], cwd=target, check=True, env=env)
    subprocess.run(["flutter", "analyze"], cwd=target, check=True, env=env)
    subprocess.run(["flutter", "test"], cwd=target, check=True, env=env)
    subprocess.run(["flutter", "build", "appbundle", "--release",
                    f"--dart-define=SNAP_HTTPS_ORIGIN={origin}"], cwd=target, check=True, env=env)
    bundle = target / "build/app/outputs/bundle/release/app-release.aab"
    if not bundle.is_file():
        sys.exit("Release bundle missing.")
    # Check the JAR signature and that the embedded certificate is the selected key.
    subprocess.run(["jarsigner", "-verify", str(bundle)], check=True, stdout=subprocess.DEVNULL)
    embedded = subprocess.check_output(["keytool", "-printcert", "-jarfile", str(bundle)], text=True)
    expected = subprocess.check_output(["keytool", "-list", "-v", "-keystore", str(key),
                                        "-alias", env["SNAP_KEY_ALIAS"], "-storepass:env",
                                        "SNAP_STORE_PASSWORD"], env=env, text=True)
    def fingerprint(text):
        m = re.search(r"SHA256:\s*([A-Fa-f0-9:]{95})", text)
        if not m:
            raise ValueError("Signing certificate fingerprint unavailable.")
        return m.group(1).replace(":", "").lower()
    actual = fingerprint(embedded)
    if actual != fingerprint(expected):
        sys.exit("Bundle signing certificate does not match the selected key.")
    output.mkdir(mode=0o700)
    dest = output / "snap-ai-private-beta.aab"
    shutil.copy2(bundle, dest)
    digest = hashlib.sha256(dest.read_bytes()).hexdigest()
    (output / "manifest.json").write_text(json.dumps({
        "bundle": dest.name, "sha256": digest, "signingCertificateSha256": actual,
        "origin": origin, "distribution": "private-beta; not published"
    }, indent=2) + "\n", encoding="utf-8")
    print("Signed bundle and checksum verified locally:", dest)

if __name__ == "__main__":
    main()
