# SpendHush developer guide

[About SpendHush](README.md) | [Android download page](https://spendwise-ly.vercel.app/download/) | [Privacy policy](https://spendwise-ly.vercel.app/download/privacy.html)

**New developer?** Complete steps 1 and 2 for the website. Continue through step 4 for an Android test APK. Only the release maintainer needs the production signing files.

## How the project works

React and TypeScript provide the shared UI. Vite builds the website. Capacitor packages that same UI inside an Android app. Vercel hosts the product page and APK downloads. Visitors without a browser ledger go to the download page. Keep the old browser origin available so existing users can export records. There is no SpendHush server that stores users' expenses.

- Records live in IndexedDB through Dexie. A browser profile, a different web origin, the debug APK and the public APK each have separate storage.
- The web app caches its assets for offline use. The Android APK bundles its assets. Publishing a new website does not update installed APKs.
- Both versions support local backup files. Android also supports optional encrypted Google Drive backups. A backup is a snapshot. Changes do not sync between devices.
- Protect the device itself. Backup passwords protect backup files. Older installations with a PIN or app password still need their original credentials to unlock records.

**Before moving records**, export a password-protected backup from the original installation. Restore it on the destination and compare totals, dates and categories. Keep the original until you have verified the copy. Clearing site data, clearing Android app storage or uninstalling can erase local records.

## 1. Set up a development machine

Commands below use Windows PowerShell. Run them from the repository root, the folder containing `package.json`. Stop if a command fails. On macOS or Linux use `pnpm` instead of `pnpm.cmd` and `./android/gradlew` instead of `.\android\gradlew.bat`.

Install [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org/en/download) 22. The repository includes `.nvmrc`. The release machine used Node 22.18 and pnpm 11.6.0.

```powershell
node --version
npm.cmd install --global pnpm@11.6.0
pnpm.cmd --version
git clone https://github.com/hprasath2306/expense-tracker.git
Set-Location expense-tracker
pnpm.cmd install --frozen-lockfile
```

Already have the repository? Open PowerShell in that folder and skip the clone and directory change. Use pnpm so the dependency versions follow `pnpm-lock.yaml`. Basic development needs no database server, Google credentials or environment file.

## 2. Run the website

```powershell
pnpm.cmd dev
```

Open the Local URL printed by Vite, usually http://localhost:5173/. Use sample expenses. Press Ctrl+C to stop. A different port or hostname opens a different local store.

For the production build and download page, run these commands instead.

```powershell
pnpm.cmd build
pnpm.cmd preview
```

Open the preview URL, usually http://localhost:4173/. Append `download/` for the landing page or `download/privacy.html` for the privacy policy. The build copies signed APKs from `releases/` into `dist/download/`. Editing `dist/` directly is temporary.

## 3. Prepare Android Studio once

1. Install [Android Studio](https://developer.android.com/studio). On its welcome screen choose **More Actions > SDK Manager**.
2. In **SDK Platforms**, install Android 16 (API 36). In **SDK Tools**, install Android SDK Platform-Tools, Android SDK Command-line Tools and Build-Tools. The release machine has Build-Tools 35.0.0 and 36.0.0. Apply the changes and accept the licences.
3. Install a compatible JDK. This project uses Java 21 source compatibility and Gradle 8.14.3. The release build was tested with JDK 24. Use the actual JDK and SDK paths on your machine.
4. Set these variables in each new PowerShell session, or save them through Windows Environment Variables.

```powershell
$env:JAVA_HOME = "$env:ProgramFiles\Java\jdk-24"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
& "$env:JAVA_HOME\bin\javac.exe" -version
& "$env:ANDROID_HOME\platform-tools\adb.exe" version
Test-Path "$env:ANDROID_HOME\platforms\android-36\android.jar"
.\android\gradlew.bat -p android --version
```

The path check should return `True`. The first build downloads Gradle and Android dependencies. The repository already contains the Android project and Gradle wrapper. Skip Capacitor init, adding Android and creating a new Android Studio project.

## 4. Build and install a test APK

```powershell
pnpm.cmd android:sync
.\android\gradlew.bat -p android :app:assembleDebug :app:signingReport
```

The test APK is saved to `android/app/build/outputs/apk/debug/app-debug.apk`.

Copy that file to a test phone and open it, or connect a USB debugging device, approve the computer on the phone and run the following.

```powershell
$adb = "$env:ANDROID_HOME\platform-tools\adb.exe"
& $adb devices
& $adb install -r .\android\app\build\outputs\apk\debug\app-debug.apk
```

For the Android Studio interface, run `pnpm.cmd android:open` after syncing. Wait for Gradle, choose an emulator or connected phone and click Run. Use an emulator image with Google Play services for Drive testing.

**Repeat `pnpm.cmd android:sync` after changing React, CSS or Capacitor plugins.** It builds the web assets and copies them into Android. Then rebuild the APK. A Gradle build alone can package old screens.

## 5. Google Drive configuration

| Build | Android application ID | Signing key |
| --- | --- | --- |
| Debug | `com.hprasath.spendwise` | Local Android debug key |
| Public release | `com.hprasath.spendwise.mobile` | Original SpendWise release key |

The release suffix comes from `android/app/build.gradle`. Use the application ID above when registering OAuth, including the suffix for production.

1. In [Google Cloud Console](https://console.cloud.google.com/) select the existing SpendWise project and enable Google Drive API.
2. Under **Google Auth Platform > Branding**, enter SpendHush, spendhush.support@gmail.com as the support email, contact email and the homepage and privacy links at the top of this guide. Use the download page as the homepage.
3. Under **Data Access**, add only `https://www.googleapis.com/auth/drive.file`. Under **Audience**, use External. Add test accounts during Testing. Check that public releases are In production.
4. Under **Clients**, create an Android client for each application ID and signing certificate pair. Use the matching variant's SHA-1 from `:app:signingReport`. A new developer machine usually has a different debug key. Keep existing release credentials intact. No OAuth client secret goes in the app.

On Android open **Settings > Save a backup > Google Drive backup**. Complete the one-time password setup, connect and choose a schedule. Confirm a new phone restore generates a fresh recovery code. Restoring from Settings must keep the existing backup key. Verify the first upload in the **SpendHush Backups** Drive folder (existing users may see **SpendWise Backups**). Keep the password separately. SpendHush cannot recover it.

The app prepares encrypted snapshots locally. WorkManager checks daily, initially targeting 6 am. Connectivity and Android power management may delay uploads. Empty expense lists and already uploaded revisions are skipped. The app checks the uploaded file's SHA-256 before reporting success. Keep all backups is the default. Smart storage only moves eligible older files to trash after a verified scheduled upload. See the retention rules below. See [Android test notes](ANDROID.md) and [storage and recovery notes](PRIVACY.md).

### Upgrading from SpendWise

Install the signed update in place. Keep the original signing key, package name, WebView origin, website origin, IndexedDB names, Drive folder marker, Capacitor plugin ID, encryption context and the .spendwise format. The Google OAuth display name is managed separately under Branding. Verify that both old and new files open before retiring a device.

### Drive backup and recovery

- Choose daily, every 3 days, weekly, monthly or manual only. The first backup is requested immediately. Scheduled checks use local calendar days from the last verified upload. WorkManager timing is approximate. Manual mode does not schedule periodic uploads.
- In Settings > Restore from a backup, choose View Google Drive backups or open a file. On a new phone, use Restore from backup on the welcome screen. Select a date, unlock locally, review counts and prefer merging. Save a separate local copy before replacing records. Keep the previous password when changing passwords.
- Smart storage keeps the latest copy on 7 distinct backup days (4 for weekly, 12 for monthly), the latest copy from each of 4 completed weeks with backups (except monthly mode), 12 completed months with backups and every completed year with backups. Overlapping rules keep one file. There is no fixed file cap.
- The cleanup index is local. Manual and initial copies, older SpendWise files and other devices are excluded. Disabling Smart storage, disconnecting, changing passwords or restoring retires the previous cleanup index. A drop of at least half compared with the last verified or staged count pauses uploads until reviewed. Check Settings > Save a backup > Google Drive backup.
- A failed upload never starts cleanup. Eligible files go to Drive trash, never permanent deletion by this app. In Settings > Backup password, users can reset protection for future files with their phone screen lock. Earlier backups still need their original password or matching recovery code. A user who removes files from Drive can still lose backups.

## 6. Test before publishing

```powershell
pnpm.cmd lint
pnpm.cmd build
pnpm.cmd exec playwright install chromium
pnpm.cmd test
```

Playwright starts the preview server on port 4329. Leave that port free. To use installed Edge instead, set `$env:PW_CHANNEL = 'msedge'` before testing. For WebKit, install it with `pnpm.cmd exec playwright install webkit` and set `$env:PW_WEBKIT = '1'` in a fresh session.

- Run `node tests/update.mjs` after building to test web updates, unsaved drafts and offline reopening. For legacy migrations, `node tests/upgrade.mjs <previous-dist-directory>` expects a separate older web build with the original lock setup screens.
- Browser tests simulate the Android bridge. Also test the signed APK on a phone. Add sample expenses, test offline reopening, connect Drive, download a backup and restore it in a separate profile. Check the next scheduled upload after editing a record.
- Install the previous public APK and add a recognisable expense. Update in place with the new release and verify the record, preferences and backup status. Never use a user's only copy as test data.

## 7. Build a signed public update

**Keep the original signing key.** A new key cannot update the installed public APK. On a new machine, obtain the original signing files securely from the release maintainer. Keep an encrypted offline copy. Never commit or share signing files, passwords or user backups.

Gradle expects these files under the current user's home directory.

```text
.android/spendwise-release/
  release.p12             PKCS12 keystore, alias spendwise
  signing-password.txt    Store and key password
```

1. In `android/app/build.gradle`, increment the integer `versionCode` and update `versionName`. Keep the application ID and suffix unchanged. Release 1.5.0 uses code 12.
2. Match the version in `package.json` with the Android version. The Settings footer reads it automatically.
3. Run the following commands, replacing the example version with your new version.

```powershell
$version = '1.5.0'
pnpm.cmd android:sync
.\android\gradlew.bat -p android :app:assembleRelease :app:signingReport
if ($LASTEXITCODE -ne 0) { throw 'Release build failed' }

$apk = 'android/app/build/outputs/apk/release/app-release.apk'
$tools = "$env:ANDROID_HOME\build-tools\36.0.0"
& "$tools\apksigner.bat" verify --print-certs $apk
if ($LASTEXITCODE -ne 0) { throw 'APK verification failed' }
& "$tools\aapt.exe" dump badging $apk | Select-Object -First 1
Get-FileHash $apk -Algorithm SHA256
```

Compare the package and signing certificate against the previous public APK using the same commands. The **certificate SHA-1** stays the same for updates. The **file SHA-256** changes with the build. Confirm the version code increased. Install over the previous release on a test phone with `& $adb install -r $apk`. If Android reports a signature mismatch, stop and check the key and build variant. Do not uninstall to force the update.

## 8. Publish the APK and website on Vercel

```powershell
Copy-Item -LiteralPath $apk -Destination "releases/SpendHush-$version.apk"
```

1. Update the download link, visible version, file size and SHA-256 in `public/download/index.html`. Update the APK route and attachment filename in `vercel.json`. Keep older downloads available.
2. Run the checks in step 6. Preview the download page and test its button.
3. Inspect `git status`. Stage the intended source changes, version files, landing page, Vercel config and the signed APK. Review `git diff --cached --stat` before committing. Push the reviewed release to `main` for the connected Vercel deployment.
4. Vercel uses `pnpm build` and publishes `dist/`. The website build copies existing APKs. It does not compile Android. Keep the web app at the same origin and preserve the routes in `vercel.json`.
5. Verify the live website and compare the downloaded file with the signed release.

```powershell
$live = Join-Path $env:TEMP "SpendHush-$version.apk"
Invoke-WebRequest "https://spendwise-ly.vercel.app/download/SpendHush-$version.apk" -OutFile $live
if ((Get-FileHash $live).Hash -ne (Get-FileHash $apk).Hash) { throw 'Download mismatch' }
```

Users on the previous public release download the new APK and tap **Update**. Debug and web users must transfer records by backup and restore.

## Repository map

| Path | Purpose |
| --- | --- |
| `src/main.tsx`, `src/App.tsx` | Startup, routing, session and save operations |
| `src/pages/`, `src/components/` | Home, analytics, categories, settings, forms and recovery |
| `src/utils/database.ts`, `storage.ts`, `crypto.ts` | IndexedDB, validation, merge and encryption |
| `src/utils/android.ts`, `drive.ts` | Android bridge and encrypted snapshot preparation |
| `src/updates.ts`, `vite.config.ts` | Web service worker, offline caching and updates |
| `src/index.css`, `src/mobile.css` | Layout, themes and text sizing |
| `android/app/src/main/java/com/hprasath/spendwise/` | Android activity, Drive API, plugin and backup worker |
| `capacitor.config.ts`, `android/variables.gradle` | App configuration and Android SDK versions |
| `public/download/`, `releases/` | Landing page, privacy policy, screenshots and signed APKs |
| `tests/` | Browser, backup, migration and update checks |

## Common problems

| Symptom | What to check |
| --- | --- |
| SDK location missing | Check `ANDROID_HOME` and install API 36 in SDK Manager. |
| Java or Gradle fails | Check `JAVA_HOME` and the JVM reported by the wrapper. Use the same Gradle JDK in Android Studio. |
| Old UI after rebuilding | Run Android sync again, rebuild and confirm the installed version in Settings. |
| Google Drive sign-in fails | Check Google Play services, OAuth audience, application ID and signing certificate SHA-1. |
| Expenses appear missing | Check the original browser profile, origin and installed package before changing anything. |
| Backup reminders are hidden | Android hides them while automatic Drive backups are healthy. Device storage settings are web-only. |

Open **Settings > Help & Support** for offline answers or email [spendhush.support@gmail.com](mailto:spendhush.support@gmail.com). The email draft includes the app version and, on Android, the OS version. Never send passwords, backup files or financial details.
