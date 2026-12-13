import { useEffect, useCallback, useEffectEvent } from 'react';

export function useDiscard(close: () => void, fields: string[], active = true) {
  const value = JSON.stringify(fields);
  const shouldDiscard = useEffectEvent(
    (initial: string) => initial === value || window.confirm('Discard unsaved changes?'),
  );
  const dismiss = useEffectEvent(close);
  const initial = useEffectEvent(() => value);
  useEffect(() => {
    if (!active) return;
    const saved = initial();
    const push = () => history.pushState({ ...history.state, sheet: true }, '');
    if (!history.state?.sheet) push();
    function back() {
      if (shouldDiscard(saved)) dismiss();
      else push();
    }
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [active]);
  const onClose = useCallback(() => history.back(), []);
  function done() {
    if (history.state?.sheet) history.back();
    close();
  }
  return { onClose, done };
}
