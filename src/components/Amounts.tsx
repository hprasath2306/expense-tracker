import { Eye, EyeOff } from 'lucide-react';
import { useApp } from '../context/AppContext';
export default function Amounts() {
  const { hidden, toggleAmounts } = useApp();
  return (
    <button
      className="tap"
      aria-label={hidden ? 'Show amounts' : 'Hide amounts'}
      onClick={toggleAmounts}
    >
      {hidden ? <EyeOff /> : <Eye />}
    </button>
  );
}
