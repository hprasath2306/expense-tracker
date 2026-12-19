# SpendHush

**SpendHush is an Android expense tracker that works offline.** Record a purchase, look up yesterday’s expenses or see where your money went this month. You can start without creating an account.

[Download SpendHush for Android](https://spendwise-ly.vercel.app/download/) · [Privacy policy](https://spendwise-ly.vercel.app/download/privacy.html) · [Email support](mailto:spendhush.support@gmail.com)

## What does SpendHush mean?

**Spend** means to pay money for something. **Hush** means “to be quiet” or “to become quiet.”

We chose **SpendHush** because spending is personal. You might want to remember what you paid for lunch without sharing your spending history. SpendHush keeps your records on your device. You decide whether to save a copy somewhere else.

## What can I do with it?

| I want to… | Where to go |
| --- | --- |
| Record ₹80 for breakfast | Tap **+**, enter **80**, choose **Food & Dining** and tap **Save expense**. |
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

Tap an expense to edit it or repeat it for a new purchase. If you have several receipts to enter, use **Save and add another**.

## What happens if I lose my phone?

SpendHush has no central copy of your expenses. **If you lose your phone or clear the app’s data, you’ll need a backup to get your records back.**

Open **Settings → Save a backup** and choose either option.

- **Local backup** lets you save a file yourself. Keep a copy somewhere you can reach without your phone. You can set a reminder in Settings.
- **Google Drive backup** saves an encrypted copy to your own Google Drive. Connect your account and select daily, every three days, weekly, monthly or manual backups. You can choose a preferred time or tap **Back up now**.

Automatic backups skip empty or unchanged records. Android may delay an upload until the phone has internet or enough battery power. Check **Last verified upload** to see when the last copy reached Drive.

**On your first use**, choose a backup password of at least 12 characters and keep the recovery code away from your phone. This works offline. One password protects new local and Drive backups. You still need to save a file or turn on Drive backups. Use your phone screen lock to protect access to the app.

**Already using SpendHush?** If you already set up a shared password and recovery code, you can continue as usual. Otherwise, finish setup before editing expenses. For older Drive setups, confirm your existing password and save your new code. SpendHush verifies a new Drive copy before switching. If you are offline, you can still view expenses and export an encrypted copy. Use Drive help if you need to reconnect or explicitly stop automatic backups.

**If you forget the password**, choose **Use recovery code** during restore. If your records are still on the phone, choose **Forgot password?** and confirm your screen lock to set a new password. Earlier copies need their original password or matching code. Support cannot unlock them.

### What if I delete an expense by mistake?

Open **Settings → Restore from a backup**. Select **View Google Drive backups** or choose a local file. Choose a copy from before the deletion and tap **View backup**. If asked, enter its password and tap **View backup details**. Check the expense count, dates and total before tapping **Restore backup**. Choose **Keep my records and add new ones** to bring back missing expenses while keeping newer entries.

Restoring a backup leaves the saved copy in Drive. If your expense count drops by half or more, SpendHush pauses Drive backups so you can review what happened.

**Keep all backups** is the default. If you turn on **Smart storage**, SpendHush keeps recent copies and selected older ones, including one from each year with backups. Only after checking a new scheduled upload can it move older eligible copies to Drive trash. Manual backups, copies from other devices and files saved before you enabled Smart storage are excluded.

## Installing, updating or moving phones

- **First install** — Download the Android installation file (APK) from the [official download page](https://spendwise-ly.vercel.app/download/) and open it on a phone or tablet running Android 7 or later.
- **Updating SpendHush or SpendWise** — SpendWise was the previous name. If you installed it from our website, save a backup, open the latest APK on the same device and tap **Update**. Do not uninstall the existing app.
- **Moving to a new phone** — On the welcome screen, choose **Restore from backup**. Open a saved file or connect the same Google Drive account. After you confirm the restore, save the fresh recovery code. Your verified password becomes the backup password for this phone. If you used a recovery code, a short password or a readable JSON file, choose a new password first. The fresh code opens future copies only. Save a new backup and compare your totals before clearing the old phone.
- **Moving from the old browser version** — Open the original browser on the same device and save a password-protected backup. Restore the file in the Android app. The Android APK is the only supported version going forward.

A backup captures your records at a point in time. If you use a phone and a tablet, adding an expense on one device won’t automatically update the other.

## What’s in this project?

| Folder | What you’ll find |
| --- | --- |
| [src/pages](src/pages/) | The screens people use, including Home, Analytics, Categories, Settings and Help. |
| [src/components](src/components/) | Parts of those screens, such as the expense form and backup controls. |
| [src/utils](src/utils/) | How the app saves records, calculates totals and protects backup files. |
| [android](android/) | The Android app, including scheduled backups and the connection to Google Drive. |
| [public/download](public/download/) | The download website, screenshots and privacy policy. |
| [releases](releases/) | Android installation files. |
| [tests](tests/) | Checks for everyday tasks, updates and recovery of saved records. |

Want to run the project or build an APK? The [developer guide](DEVELOPMENT.md) walks through setup, testing and publishing.

## Need help?

Open **Settings → Help & Support** for offline answers or email [spendhush.support@gmail.com](mailto:spendhush.support@gmail.com). Describe what happened and include any error message. Please leave out passwords, backup files and personal financial details.
