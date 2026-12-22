"""Generate clean Android platform files without activating legacy empty scaffolds."""
from pathlib import Path
import shutil
import subprocess
import sys
import xml.etree.ElementTree as ET

source = Path(__file__).resolve().parents[1]
target = source / ".mobile-build"
if target.exists():
    shutil.rmtree(target)
flutter = shutil.which("flutter")
if not flutter:
    sys.exit("Flutter SDK required (3.35.7 tested in CI).")
subprocess.run([flutter, "create", "--platforms=android", "--project-name=snap_ai_mobile",
                "--org=com.snapai", "--no-pub", str(target)], check=True)
shutil.copy2(source / "pubspec.yaml", target / "pubspec.yaml")
shutil.copy2(source / "analysis_options.yaml", target / "analysis_options.yaml")
shutil.rmtree(target / "lib")
(target / "lib").mkdir()
for filename in ["main.dart", "snap_api.dart", "mobile_assistant.dart", "mobile_home.dart", "mobile_community.dart", "mobile_library.dart", "mobile_learning.dart", "mobile_wellness.dart"]:
    shutil.copy2(source / "lib" / filename, target / "lib" / filename)
shutil.rmtree(target / "test", ignore_errors=True)
(target / "test").mkdir()
shutil.copy2(source / "test" / "mobile_smoke_test.dart", target / "test" / "mobile_smoke_test.dart")
(target / "tool").mkdir(exist_ok=True)
shutil.copy2(source / "tool" / "live_api_check.dart", target / "tool" / "live_api_check.dart")
# Debug only: the API remains bound to 127.0.0.1 and is accessed using adb reverse.
manifest = target / "android/app/src/debug/AndroidManifest.xml"
ns = "http://schemas.android.com/apk/res/android"
ET.register_namespace("android", ns)
tree = ET.parse(manifest)
root = tree.getroot()
app = root.find("application")
if app is None:
    app = ET.SubElement(root, "application")
app.set("{" + ns + "}usesCleartextTraffic", "true")
ET.register_namespace("tools", "http://schemas.android.com/tools")
app.set("{http://schemas.android.com/tools}replace", "android:usesCleartextTraffic")
tree.write(manifest, encoding="utf-8", xml_declaration=True)
main_manifest = target / "android/app/src/main/AndroidManifest.xml"
tree = ET.parse(main_manifest)
main_root = tree.getroot()
permission = ET.Element("uses-permission", {"{" + ns + "}name": "android.permission.INTERNET"})
if not any(p.get("{" + ns + "}name") == "android.permission.INTERNET" for p in main_root.findall("uses-permission")):
    main_root.insert(0, permission)
main_root.find("application").set("{" + ns + "}usesCleartextTraffic", "false")
main_root.find("application").set("{" + ns + "}label", "Snap AI")
tree.write(main_manifest, encoding="utf-8", xml_declaration=True)
# Never allow a release variant to inherit the generated debug signing key.
gradle = target / "android/app/build.gradle.kts"
text = gradle.read_text(encoding="utf-8")
anchor = "    buildTypes {"
debug_signing = 'signingConfig = signingConfigs.getByName("debug")'
if text.count(anchor) != 1 or text.count(debug_signing) != 1:
    sys.exit("Unexpected Flutter Gradle template. Review release signing setup.")
text = text.replace(anchor, """    signingConfigs {
        val names = listOf("SNAP_KEYSTORE", "SNAP_STORE_PASSWORD", "SNAP_KEY_ALIAS", "SNAP_KEY_PASSWORD")
        if (names.all { !System.getenv(it).isNullOrBlank() }) {
            create("release") {
                storeFile = file(System.getenv("SNAP_KEYSTORE"))
                storePassword = System.getenv("SNAP_STORE_PASSWORD")
                keyAlias = System.getenv("SNAP_KEY_ALIAS")
                keyPassword = System.getenv("SNAP_KEY_PASSWORD")
            }
        }
    }
""" + anchor)
text = text.replace(debug_signing, 'signingConfig = signingConfigs.findByName("release")')
gradle.write_text(text, encoding="utf-8")
print("Android project generated:", target)
