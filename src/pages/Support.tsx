import { useState } from 'react';
import { registerPlugin } from '@capacitor/core';
import { Link } from 'react-router-dom';
import { Copy, Mail } from 'lucide-react';
import { version } from '../../package.json';
import { android } from '../utils/android';

const address = 'spendhush.support@gmail.com';
const support = registerPlugin<{ compose(): Promise<void> }>('SpendHushSupport');
const webDraft =
  'mailto:' +
  address +
  '?subject=' +
  encodeURIComponent('SpendHush support') +
  '&body=' +
  encodeURIComponent('Please describe what happened here.\r\n\r\nSpendHush ' + version + ' (web)');

export function Contact() {
  const [message, notify] = useState('');
  return (
    <>
      <p>
        Tell us what you were trying to do and what happened. Include any error message you saw.
      </p>
      <p className="guide">
        Never share passwords, backup files, expense records or screenshots with financial details.
      </p>
      <div className="support-address">
        <span>{address}</span>
        <button
          type="button"
          className="link"
          aria-label="Copy email address"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(address);
              notify('Email address copied.');
            } catch {
              notify('Select the address above and copy it into your email app.');
            }
          }}
        >
          <Copy aria-hidden="true" size={19} />
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      <a
        className="btn-primary support-email"
        href={webDraft}
        onClick={async (event) => {
          notify('');
          if (!android) return;
          event.preventDefault();
          try {
            await support.compose();
          } catch {
            notify(
              'Could not open an email app. Copy the address above and use your usual email service.',
            );
          }
        }}
      >
        <Mail size={20} aria-hidden="true" />
        Open email app
      </a>
      <p>
        You can review the draft before sending. It includes{' '}
        {android ? 'the SpendHush and Android versions' : 'the SpendHush web version'}. No records
        are attached.
      </p>
    </>
  );
}

export function Questions() {
  return (
    <>
      <details>
        <summary>Where are my expenses saved?</summary>
        <p>
          Your expenses stay{' '}
          {android ? 'in the app on this device' : 'in this browser on this device'}. Clearing{' '}
          {android ? 'app data or uninstalling SpendHush' : 'site data'} can erase them. Keep a
          backup somewhere you can reach without this device.
        </p>
      </details>
      <details>
        <summary>How do I move to another phone?</summary>
        <p>
          On the old phone, open Settings and choose Save a backup. Save a password-protected file
          and transfer it to your new phone. On the welcome screen, choose Restore from backup.
        </p>
        {android && (
          <p>
            With a verified Google Drive backup, you can use the same Google account on your new
            Android phone instead. After restoring, save your fresh recovery code for new backups.
            Keep the old password or code for earlier copies. Turn on Drive backups on the new phone
            if you want them.
          </p>
        )}
        <p>
          Check your totals and older expenses on the new phone before removing anything from the
          old one. The two devices do not sync.
        </p>
      </details>
      <details>
        <summary>How do I restore a backup?</summary>
        <p>
          In Settings, choose Restore from a backup.{' '}
          {android
            ? 'View Google Drive backups and select a date, or choose a saved file.'
            : 'Choose your saved file.'}{' '}
          Choose View backup. If asked, enter the password and tap View backup details. Check the
          dates and total, then tap Restore backup when ready.
        </p>
        <p>
          Choose Keep my records and add new ones to keep existing expenses. Save a separate copy
          before replacing everything.
        </p>
      </details>
      <details>
        <summary>What if I forgot my backup password?</summary>
        <p>
          When opening a backup, choose Use recovery code if you saved one for that file. Older
          files without recovery need their original password.
        </p>
        {android && (
          <p>
            Still have your records? In Settings, choose Backup password, then Forgot password.
            Confirm your phone screen lock to protect future copies. Keep older passwords and codes
            for older files.
          </p>
        )}
        <p>Support cannot open encrypted files. Never share a password or recovery code.</p>
      </details>
      <details>
        <summary>Why hasn't my automatic backup happened?</summary>
        {android ? (
          <>
            <p>
              Open Settings, then Save a backup and Google Drive backup. Check the last verified
              upload and any warnings. Automatic backups skip empty or unchanged records.
            </p>
            <p>
              Check that you have internet and space in Drive. Android can delay uploads to save
              battery. Check the schedule under Backup settings. Manual only requires you to tap
              Back up now.
            </p>
            <p>
              If backups are paused after a large drop in expenses, check your records before
              resuming.
            </p>
          </>
        ) : (
          <p>
            Automatic Google Drive backups are available in the Android app. In this browser, choose
            Save a backup in Settings. A reminder prompts you to save a file yourself.
          </p>
        )}
      </details>
      <details>
        <summary>Can anyone else see my expenses?</summary>
        <p>
          Anyone who can open SpendHush on your unlocked device can see your records. Use a screen
          lock. New backup files require a password. Anyone with an older unprotected JSON file can
          read it.
        </p>
        {android && (
          <p>
            Optional Drive backups are encrypted on the device before upload. Google can see the
            file name, size and upload time.
          </p>
        )}
      </details>
      <Link state={{ settings: true }} to="/settings/contact">
        Still need help? Contact support
      </Link>
    </>
  );
}
