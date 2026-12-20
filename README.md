# Tambola Master

A standalone 1–90 caller for live games. The web app uses vanilla JavaScript, local fonts, local speech and browser storage. There are no accounts, backend services or runtime downloads.

[Download the Android APK (v1.3, debug signed)](https://github.com/Venkatarigopula/TambolaMaster/releases/download/v1.3/Tambola-Master-1.3.apk)

<img src="menu-preview.png" width="260" alt="Main menu"> <img src="caller-preview.png" width="260" alt="Number caller">

## Run locally on Windows

Install Node.js 22 and JDK 21 and add both to PATH. Open PowerShell in the cloned project folder.

In PowerShell, run

```powershell
node stage.cjs
jwebserver -b 127.0.0.1 -p 8080 -d "$PWD\www"
```

Open http://127.0.0.1:8080/index.html in Edge or Chrome. Ctrl+C stops the static file server. JDK 18+ includes jwebserver. Opening index.html directly does not enable PWA caching.

## Playing

On phones the four game buttons stay at the bottom. Tap the sliders icon in the header to adjust voice, volume and timing or to pause or stop speech. Tap Done to return to the board. The settings panel leaves automatic play running, so pause the game first if needed.

- Start draws immediately. Pause suspends automatic draws. Resume waits the selected interval. Next works in either mode. A new call interrupts any unfinished number.
- The five recent numbers run newest first. Red marks called numbers and the dark outline marks the latest. The board has ten rows of nine. Automatic calling ends at 90.
- The default delay is five seconds after speech finishes. Repeat announces the last number and restarts the delay. Pause voice interrupts audio and holds the timer. Resume voice repeats the entire number so no digit is lost. Stop voice ends that utterance and allows the automatic timer to continue. Set volume to zero for silent play.
- Under Voice, choose Heart (US female), Emma (UK female), Michael (US male) or George (UK male). These built-in synthetic English voices use 360 locally packaged MP3 calls in assets/audio, generated with Kokoro-82M using kokoro-js. No speech model runs on the phone. Up to three additional device voices appear when available. A device voice error switches to Heart. Choose a voice and tap Repeat to hear the last call without drawing another number. Slow, Medium and Fast use rates 0.7, 1.0 and 1.3.
- Restart asks before clearing calls and retains preferences. A refresh restores the same sequence from localStorage on this browser and origin. Automatic games reopen paused. Clearing site data removes saved games. Keep the app visible during play as background timers can be throttled.
- Use the header button for full screen on supported browsers.

## Install and use offline

Wait for **Offline ready**. In Edge choose Apps → Install this site as an app, or use Chrome's install menu. On Android open an HTTPS deployment of the contents of www in Chrome and choose Add to Home screen → Install. The computer's loopback address works only on that computer. Alternatively install the Android build below.

For the web app, launch once online and wait for Offline ready before disconnecting. The Android package includes every recording at installation. No extra voice data or connection is required for built-in voices. Test Repeat and media volume before an event.

## Files and checks

- index.html, style.css and script.js contain the interface, game and voice controls.
- manifest.json, service-worker.js and assets/icons/icon-{192,512}.png provide installation and offline caching.
- stage.cjs copies the web files into www. After editing cached files, increment the cache version in service-worker.js and run the staging command again.
- test.cjs runs a headless Edge integration test with a fresh profile and simulated speech. It uses a real service worker, offline network mode and localStorage. It does not verify audible output.
- package.json and capacitor.config.json configure Android packaging. android contains the Gradle project, launcher, splash theme and native CallerSpeech plugin. The Gradle wrapper is included.

With the server running, open a second PowerShell in TambolaMaster and run

```powershell
node stage.cjs
node test.cjs
```

The tests check responsive widths, speech interruption and errors, auto delay, pause/resume, manual calls, offline reload, restoration, uniqueness, completion, recent order and restart. Temporary .edge-* profiles can be removed after Edge exits.

## Android APK and Google Play bundle

Use JDK 21 for Gradle, Android SDK command-line tools with accepted licenses, SDK platform 35, build tools 35.0.0 and Gradle 8.11.1. Install Android Studio with its SDK manager and command-line tools first. The commands assume the default Windows SDK location and JDK 21 at C:\Java\jdk-21. Adjust those paths to your installation. Initial dependency downloads require internet access.

From TambolaMaster in PowerShell run

```powershell
$env:JAVA_HOME='C:\Java\jdk-21'
$env:ANDROID_HOME="$env:LOCALAPPDATA\Android\Sdk"
$env:Path="$env:JAVA_HOME\bin;$env:ANDROID_HOME\cmdline-tools\latest\bin;$env:ANDROID_HOME\platform-tools;$env:Path"
sdkmanager.bat --licenses
sdkmanager.bat "platform-tools" "platforms;android-35" "build-tools;35.0.0"
npm.cmd ci
npm.cmd run stage
npx.cmd cap sync android
Set-Location android
.\gradlew.bat assembleDebug
adb install -r .\app\build\outputs\apk\debug\app-debug.apk
```

Enable USB debugging and authorize the device for adb install. The project already links Capacitor Android directly. Use npm.cmd run stage
npx.cmd cap sync android from the project root to refresh packaged assets after web edits. Test offline launches, voice data, volume, rotation and speech interruptions on a physical phone.

For a release bundle run the following from android. Use your existing upload key for an existing Play listing. Only run keytool to create a key for a new app. Back up the keystore and passwords securely outside this project.

```powershell
.\gradlew.bat bundleRelease
keytool -genkeypair -keystore "$HOME\tambola-upload.jks" -alias upload -keyalg RSA -keysize 2048 -validity 10000
jarsigner -keystore "$HOME\tambola-upload.jks" .\app\build\outputs\bundle\release\app-release.aab upload
jarsigner -verify .\app\build\outputs\bundle\release\app-release.aab
```

Before upload, check current Google Play target API requirements, update compileSdk and targetSdk and compatible tooling as needed, and increase versionCode for each release. The application ID is com.tambolamaster.app. No release signing credentials are included.
