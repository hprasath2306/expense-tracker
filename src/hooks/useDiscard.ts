import { ask } from '../utils/confirm';
import { useEffect, useCallback, useEffectEvent, useRef } from 'react';

export function useDiscard(close: () => void, fields: string[], active = true) {
  const baseline = useRef('');
  const finished = useRef(false);
  const value = JSON.stringify(fields);
  const changed = useEffectEvent(() => baseline.current !== value);
  const dismiss = useEffectEvent(close);
  const initial = useEffectEvent(() => value);
  useEffect(() => {
    if (!active) return;
    baseline.current = initial();
    finished.current = false;
    const push = () => history.pushState({ ...history.state, sheet: true }, '');
    if (!history.state?.sheet) push();
    async function back() {
      if (document.querySelector('dialog[open]')) {
        push();
        return;
      }
      if (finished.current || !changed()) {
        dismiss();
        return;
      }
      push();
      if (await ask('Discard unsaved changes?', 'Discard changes', 'Keep editing')) {
        finished.current = true;
        history.back();
      }
    }

    const sheet = document.querySelector<HTMLElement>('.modal');
    const previous = document.activeElement;
    if (sheet) {
      sheet.setAttribute('aria-modal', 'true');
      if (!sheet.contains(previous))
        sheet.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    }
    function key(event: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return;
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
