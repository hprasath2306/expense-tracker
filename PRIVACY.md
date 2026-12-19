# SpendHush 1.3 privacy and recovery

## Before updating

Use the existing Export option, verify the file is saved, and keep it private. Older JSON exports are readable. Close other SpendWise or SpendHush tabs before the upgrade. Deploy on the same HTTPS origin with a fallback to index.html for client routes. Changing the scheme, host, port or browser profile can give the app a different storage area.

## How records move

SpendHush reads legacy expenses, categories and budgets from localStorage. After validating the records it writes a single snapshot to IndexedDB, reads it back and compares it with the source before removing matching legacy keys. Existing users start with protection off. Existing protected records still require their original password or PIN. New installations rely on device access controls. New users can choose it before creating a record.

The database uses a revision check to reject stale writes. Each save replaces the whole snapshot in a transaction. Large histories require more memory and processing per edit. If loading fails, try again after closing other tabs. Export recovery data before resetting. A recovery file contains raw local state for manual recovery and is not a normal import file. It may include readable records. Storage failures can prevent even recovery export.

## Existing protection modes

- Off keeps records readable in IndexedDB.
- PIN adds a six-digit interface lock and progressively delays retries in the current page. The records remain readable in storage.
- Enhanced privacy uses a local password of at least 12 characters. Losing that password can mean losing all local records. Timeouts, reminder settings, lock mode, revision and cryptographic parameters remain readable.

Version 1 derives an AES-256-GCM key with PBKDF2-HMAC-SHA256, 600,000 iterations and a random 16-byte salt per password setup or encrypted export. Each write uses a fresh 12-byte IV. The authenticated context distinguishes ledger, PIN verification and backup. The unlocked session holds the ledger and a non-exportable CryptoKey in memory. Locking reloads the app and discards unsaved input.

Protection applies to the current stored records. It cannot guarantee removal of past copies, browser or device snapshots, protection of an unlocked session, or protection from compromised device or hosting software. The app downloads code, fonts and updates from its host. The service worker caches app assets. No account or financial upload service is required.

## Back up and recover

Create an encrypted backup in Settings. Store the file separately from the device and save its password independently. Check the download before deleting anything. The reminder tracks download requests. The browser decides where files are saved and whether the destination syncs.

Choose Restore from backup on a new device. Unlock the file with its original password or matching recovery code. Set up backup protection separately for future files on the new phone. Restoring within an existing session preserves that session's protection settings. Merge keeps local records when IDs or budget months match. Replace discards the current ledger after confirmation. If locked out, use the forgotten PIN or password flow to replace local data from a backup or reset it. Neither option unlocks the original records.

## Appearance and privacy

The eye button masks amounts on Home, Analytics, Categories and expense details. Amounts are visible while editing or repeating an entry. Hiding amounts does not change the exported file or encrypt records. Choose Settings > Appearance to start with amounts hidden. Theme, text size and the amount display options are device preferences.

Version 1.1 keeps the version 1 database, keys and backup format. There is no conversion of balances or dates on upgrade. Display totals use integer paise. Category visibility is optional and saved with categories.

## Verification

Install the locked dependencies with pnpm install --frozen-lockfile. Run pnpm lint and pnpm build. Install the Playwright Chromium browser with pnpm exec playwright install chromium or set PW_CHANNEL to msedge with Edge installed. Run pnpm test against the production build. Use synthetic records. Before release, check installed iOS and Android apps for file saving, background locking, offline launch, screen previews and navigation with the keyboard open.

To test an upgrade, build the new version and run `node tests/upgrade.mjs path/to/previous/dist` with a copy of the previous production build. The test uses isolated browser profiles for all three protection choices. To run WebKit tests, install Playwright WebKit and run the test command with PW_WEBKIT=1.

## Optional Android Drive backup

For the current disclosure, see [the public privacy policy](public/download/privacy.html). The Android app uploads encrypted snapshots directly to the selected Drive account and verifies checksums. A local list of file IDs, checksums, timestamps and expense counts supports voluntary cleanup and deletion protection. See [backup and recovery](DEVELOPMENT.md#drive-backup-and-recovery) for the rules.
