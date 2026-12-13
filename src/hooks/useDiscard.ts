import { useEffect, useCallback, useEffectEvent, useRef } from 'react';

export function useDiscard(close: () => void, fields: string[], active = true) {
  const baseline = useRef('');
  const finished = useRef(false);
  const value = JSON.stringify(fields);
  const shouldDiscard = useEffectEvent(
    (initial: string) => initial === value || window.confirm('Discard unsaved changes?'),
  );
  const dismiss = useEffectEvent(close);
  const initial = useEffectEvent(() => value);
  useEffect(() => {
    if (!active) return;
    baseline.current = initial();
    finished.current = false;
    const push = () => history.pushState({ ...history.state, sheet: true }, '');
    if (!history.state?.sheet) push();
    function back() {
      if (finished.current || shouldDiscard(baseline.current)) dismiss();
      else push();
    }

    const sheet = document.querySelector<HTMLElement>('.modal');
    const previous = document.activeElement;
    if (sheet) {
      sheet.setAttribute('aria-modal', 'true');
      if (!sheet.contains(previous))
        sheet.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    }
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        history.back();
      }
      if (event.key !== 'Tab' || !sheet) return;
      const items = sheet.querySelectorAll<HTMLElement>(
        'button:enabled,input:enabled,select:enabled,summary',
      );
      const first = items[0],
        last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      }
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    window.addEventListener('popstate', back);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('popstate', back);
      window.removeEventListener('keydown', key);
      if (previous instanceof HTMLElement && previous.isConnected && !sheet?.contains(previous))
        previous.focus({ preventScroll: true });
    };
  }, [active]);
  const onClose = useCallback(() => history.back(), []);
  function done() {
    finished.current = true;
    if (history.state?.sheet) history.back();
    close();
  }
  return {
    onClose,
    done,
    reset: (next: string[]) => {
      baseline.current = JSON.stringify(next);
    },
  };
}
