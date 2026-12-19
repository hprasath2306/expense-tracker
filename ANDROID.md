# SpendWise Android test build

The Android app bundles the React build in a Capacitor WebView. It uses separate storage from the Vercel web app. Keep the original installation and a verified encrypted export until you have restored and compared the records. Use sample records for the debug APK.

## Local build

Use Node 22, pnpm, Android SDK 36 and a JDK compatible with Gradle 8.14.3 (tested with JDK 24). Set ANDROID_HOME and JAVA_HOME in the shell used for the build.

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd android:sync
Set-Location android
.\gradlew.bat :app:assembleDebug :app:signingReport
```

Register the debug signing certificate SHA-1 and package com.hprasath.spendwise together as a Google Android OAuth client. A release signing certificate requires a separate registration. Enable the Drive API, request only drive.file, and add the intended test accounts to the OAuth audience. No client secret belongs in the app. Release builds require a durable signing key. The debug build is for local tests only.

## Test with sample records

1. Add a sample expense. Open Settings > Save a backup > Connect Google Drive on an Android device with Google Play services.
2. Select a test account, create a separate backup password and turn on daily backup. Keep the password outside the phone. Check the verified upload time and the SpendHush Backups folder (SpendWise Backups on existing installations) in Google Drive.
3. Download the .spendwise file from Drive. On a separate clean installation or browser profile choose Restore from backup. Verify a wrong password fails, then check counts and amounts with the right password.
4. Make another edit offline. Open the app to confirm the new expense is saved. Return online, leave the app closed without force-stopping it, and verify that the next scheduled upload contains that edit. Older snapshots must remain available.
5. Disconnect, then verify further edits do not create new files. Deleting local records also stops future uploads. An upload already sent may finish. Existing Drive files and the Google account grant are managed separately by the user.

## Backup design and limits

A non-exportable encryption-only Web Crypto key is persisted in the app's IndexedDB. Legacy Drive setups continue using version 1. Version 2 stores a random data key wrapped separately by the password and recovery code, with fresh IVs for snapshots. The device keeps the wrapped keys alongside the encryption-only key. Password changes on an active Drive setup require a verified upload before replacing the local key. Never clear app data to test an upgrade on a real user's phone. The native worker reads a private encrypted file and requests access from Google Play services. It verifies the Drive account before upload and compares Drive's SHA-256 checksum before recording success. No plaintext ledger or backup password is required by the worker.

Android schedules a daily check at the preferred time (default 6 am), unless manual mode is selected. Network, battery and OS limits can delay it. The worker skips snapshots already uploaded. Keep all backups is the default. Test opt-in Smart storage using disposable data only. Verify that manual, legacy and other-device copies remain, and that restoring never starts cleanup. Empty expense histories are skipped. A local save and staging are separate operations. Reopening the unlocked app gives it another opportunity to stage the latest records. Check Settings for the last confirmed upload. Google testing grants can require reconnection after seven days. Drive can see account and file metadata.

The web app continues to use manual backups. Deploying the website will not update installed Android APKs. Run android:sync before each Android build.

## Signed release

The production build uses com.hprasath.spendwise.mobile and installs separately. Register the release SHA-1 with Google. Store the release PKCS12 and password privately outside Git under ~/.android/spendwise-release. Run android:sync and then :app:assembleRelease using the Gradle wrapper. Verify the signed APK before updating the versioned releases file, site digest, download links and version numbers. Keep a secure offline copy of the signing material for future updates.
