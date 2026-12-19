# Snap AI Android development client

Flutter 3.35.7 / Dart 3.9, Android debug only. The original Android and iOS scaffold is incomplete. The preparation script creates a clean Android project under `.mobile-build/` using Flutter's official template and copies only implemented source/tests. No production signing or iOS support is claimed.

1. From repository root run `node services/ai-service/server.mjs` (port 8002).
2. Connect an Android phone with USB debugging or use an emulator. Run `adb devices`, then `adb reverse tcp:8002 tcp:8002`.
3. In `apps/snap-ai-mobile`, run `python tool/prepare_android.py` (or `python3`).
4. `cd .mobile-build`, `flutter pub get`, `flutter run`.
5. Enter the backend terminal access code. Create an account in Settings to save chat and preferences.

For debug APK: `flutter build apk --debug`; install with `adb install -r build/app/outputs/flutter-apk/app-debug.apk`.

The app connects to 127.0.0.1:8002 only, using debug cleartext traffic over ADB forwarding. No LAN exposure. Session cookie is kept in memory, not persisted. Images are picked/captured with image_picker; the app does not intentionally save images but the plugin/OS may retain temporary cache files. AI requests still require explicit consent. The app uses the existing Node backend for all business logic.

Tests: `flutter analyze`, `flutter test` and `dart run tool/live_api_check.dart` with a fresh backend configured with the test access code and temporary data directory. CI generates the debug APK and runs these checks; real camera/device use is not covered.
