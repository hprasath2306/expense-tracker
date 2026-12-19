import { ChevronRight, ShieldCheck, X } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function PasswordNudge({ onSnooze }: { onSnooze?: () => void }) {
  return (
    <aside className="password-nudge" aria-label="Backup password reminder">
      <ShieldCheck size={22} aria-hidden="true" />
      <div>
        <strong>Protect your backups</strong>
        <p>Use one password for local and Google Drive backups.</p>
        <Link to="/settings/password" state={{ settings: true }}>
          Set backup password <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </div>
      {onSnooze && (
        <button aria-label="Remind me in a week" onClick={onSnooze}>
          <X size={18} />
        </button>
      )}
    </aside>
  );
}
