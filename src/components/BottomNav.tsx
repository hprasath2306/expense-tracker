import { useLocation, useNavigate } from 'react-router-dom';
import { Wallet, PieChart, Tag, Settings, Plus } from '../utils/icons';

const navigationSession = Math.random().toString(36);
const navItems = [
  { to: '/', icon: Wallet, label: 'Home' },
  { to: '/analytics', icon: PieChart, label: 'Analytics' },
  { to: '/categories', icon: Tag, label: 'Categories' },
  { to: '/settings', icon: Settings, label: 'Settings' },
];

export default function BottomNav({ onAddClick }: { onAddClick: () => void }) {
  const location = useLocation();
  const navigate = useNavigate();

  function handleNav(to: string) {
    // Use the current history entry even during rapid taps before the router renders.
    const path = window.location.pathname;
    if (path === to) return;
    const state = window.history.state;
    const home =
      path === '/' ? { session: navigationSession, index: state?.idx ?? 0 } : state?.usr?.home;
    if (to === '/' && home?.session === navigationSession && state.idx > home.index) {
      navigate(home.index - state.idx);
      return;
    }
    navigate(to, { replace: path !== '/', state: to === '/' ? null : { home } });
  }

  if (location.pathname === '/expenses' || location.pathname.startsWith('/settings/')) return null;
  return (
    <nav className="bottom-nav">
      <div className="bottom-nav-inner">
        {navItems.map(({ to, icon: Icon, label }) => (
          <button
            key={to}
            aria-current={location.pathname === to ? 'page' : undefined}
            className={`nav-item ${location.pathname === to ? 'active' : ''}`}
            onClick={() => handleNav(to)}
          >
            <Icon size={20} />
            <span>{label}</span>
          </button>
        ))}

        <button className="fab" onClick={onAddClick} aria-label="Add expense">
          <Plus size={24} />
        </button>
      </div>
    </nav>
  );
}
