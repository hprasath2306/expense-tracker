# SpendHush

**SpendHush is an Android expense tracker that works offline.** Record a purchase, look up yesterday’s expenses or see where your money went this month. You can start without creating an account.

[Download SpendHush for Android](https://spendwise-ly.vercel.app/download/) · [Privacy policy](https://spendwise-ly.vercel.app/download/privacy.html) · [Email support](mailto:spendhush.support@gmail.com)

## Get started

1. Download the [SpendHush 1.5.2 APK](https://spendwise-ly.vercel.app/download/SpendHush-1.5.2.apk) and open it on a phone or tablet running Android 7 or later.
2. Tap **Get started** to open Home. If you're moving phones, choose **Restore from backup** instead.
3. Tap **+**, enter an amount, choose a category and tap **Save expense**. A description is optional.

**Already using SpendHush or SpendWise?** Save a backup first. Open the new APK on the same device and tap **Update**. Keep the existing app installed. Uninstalling it can erase your records.

Version 1.5.2 simplifies the welcome screen and puts a back arrow beside the title on the Privacy, Restore and Reset screens.

## What does SpendHush mean?

**Spend** means to pay money for something. **Hush** means “to be quiet” or “to become quiet.”

We chose **SpendHush** because spending is personal. You might want to remember what you paid for lunch without sharing your spending history. SpendHush keeps your records on your device. You decide whether to save a copy somewhere else.

## What can I do with it?

| I want to… | Where to go |
| --- | --- |
| See only yesterday’s expenses | On **Home**, tap **Yesterday** to see the purchases and total for that day. |
| Find a purchase from last month | Tap the calendar to choose a date or date range. Use search if you remember the description. |
| See where my money goes | Open **Analytics** to compare spending by day or category across a week, month or year. |
| Organise my expenses | Open **Categories** to add, rename or hide categories. |
| Hide amounts while someone is nearby | Tap the eye icon on **Home**. You can also hide amounts every time you open the app. |
| Make the app easier to read | Go to **Settings → Appearance** to change text size or choose light, dark or your phone’s theme. |

<p>
  <img src="public/download/ledger.png" width="235" alt="SpendHush Home showing today’s purchases and spending totals" />
  <img src="public/download/analytics.png" width="235" alt="Analytics showing daily spending and totals by category" />
</p>

Tap an expense to edit, repeat or delete it. If you have several receipts to enter, use **Save and add another**.

## Backups and recovery

SpendHush has no central copy of your expenses. **If you lose your phone or clear the app’s data, you’ll need a backup to get your records back.**

Open **Settings → Save a backup** and choose either option.

- **Local backup** lets you save a file yourself. Keep a copy somewhere you can reach without your phone. You can set a reminder in Settings.
- **Google Drive backup** saves a copy to your own Google Drive. Connect your account and select daily, every three days, weekly, monthly or manual backups. You can choose a preferred time or tap **Back up now**.

Automatic backups skip empty or unchanged records. Android may delay an upload until the phone has internet or enough battery power. Check **Last verified upload** to see when the last copy reached Drive.

**Keep backups private.** New local and Drive files can be read without a password. Anyone with access to a file can see your records. Use your phone screen lock and keep the Drive folder private.

### Why are my Drive backups paused?

- **You previously used password-protected Drive backups.** Open **Settings → Save a backup → Google Drive backup**. Choose **Allow backups without a password** if you want to resume. Older encrypted files still need their original password or a matching recovery code, if you saved one.
- **Your expense count dropped by half or more.** Check whether any records are missing. If the change was intentional, tap **Review and resume**. If it was a mistake, restore the missing records first.

### Which backups does SpendHush keep?

**Keep all backups** is the default. If you turn on **Smart storage**, SpendHush keeps recent copies and selected older ones, including one from each year with backups. Only after checking a new scheduled upload can it move older eligible copies to Drive trash. Manual backups, copies from other devices and files saved before you enabled Smart storage are excluded.

### What if I delete an expense by mistake?

Tap **Undo** while the message is still visible. If it has disappeared and you have a backup from before the deletion, follow these steps.

1. Open **Settings → Restore from a backup**.
2. Select **View Google Drive backups** or choose a local file. Tap **View backup** for the copy you want.
3. If the file is encrypted, enter its original password or use its recovery code. Tap **View backup details**.
4. Check the dates, expense count and total. Viewing these details leaves your records unchanged.
5. Choose **Keep my records and add new ones**, then tap **Restore backup**. This brings back missing expenses and keeps newer entries.

Restoring leaves the saved copy in Drive. **Replace everything with this backup** replaces the records on this device, including any expenses you added after the backup.

### What if SpendHush can't load my records?

This message can appear when the app has trouble reading saved data. Your records may still be there. Tap **Try again** first. If the problem continues, use **Export recovery data** to save a copy for manual recovery and keep it private. This file may contain readable personal information.

Avoid uninstalling the app, clearing its storage or resetting it while you're trying to recover records. Contact support if you're unsure what to do next.

## Moving to another device

- **Moving to a new phone** — On the welcome screen, choose **Restore from backup**. Open a saved file or connect the same Google Drive account. Confirm the restore to open Home. Save a new backup and compare your totals before clearing the old phone.
- **Moving from the old browser version** — Open the original browser on the same device and save a backup. Restore the file in the Android app. The Android APK is the only supported version going forward.

A backup captures your records at a point in time. If you use a phone and a tablet, adding an expense on one device won’t automatically update the other.

## What’s in this project?

| Folder | What you’ll find |
| --- | --- |
| [src/pages](src/pages/) | The screens people use, including Home, Analytics, Categories, Settings and Help. |
| [src/components](src/components/) | Parts of those screens, such as the expense form and backup controls. |
| [src/utils](src/utils/) | How the app saves records, calculates totals, checks backup files and opens older encrypted copies. |
| [android](android/) | The Android app, including scheduled backups and the connection to Google Drive. |
| [public/download](public/download/) | The download website, screenshots and privacy policy. |
| [releases](releases/) | Android installation files. |
| [tests](tests/) | Checks for everyday tasks, updates and recovery of saved records. |

## Running the project and building an APK

For a first look at the app, follow the [local setup instructions](DEVELOPMENT.md#1-set-up-a-development-machine) and [start the development server](DEVELOPMENT.md#2-run-the-website). Use sample expenses. You can try the main screens without a Google account or a database server.

For Android, [set up Android Studio](DEVELOPMENT.md#3-prepare-android-studio-once) and [build a test APK](DEVELOPMENT.md#4-build-and-install-a-test-apk). The test app installs separately from the public release. To test Google Drive, follow the [Drive setup guide](DEVELOPMENT.md#5-google-drive-configuration).

For a public update, [run the tests](DEVELOPMENT.md#6-test-before-publishing), [sign the APK with the original release key](DEVELOPMENT.md#7-build-a-signed-public-update) and [publish the APK and website](DEVELOPMENT.md#8-publish-the-apk-and-website-on-vercel).

## Need help?

Open **Settings → Help & Support** for offline answers or email [spendhush.support@gmail.com](mailto:spendhush.support@gmail.com). Describe what happened and include any error message. Please leave out passwords, backup files and personal financial details.
