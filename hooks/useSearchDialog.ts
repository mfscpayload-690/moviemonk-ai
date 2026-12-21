import { useEffect, useRef, type KeyboardEvent } from 'react';

const tabStops = (dialog: HTMLElement) =>
  Array.from(dialog.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]'))
    .filter(element => element.tabIndex >= 0 && !element.matches(':disabled') &&
      element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden');

// Each search layer owns its own focus cycle and returns to the previous layer.
export function useSearchDialog(isOpen: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!isOpen || !dialog) return;

    // A shortcut can open search before anything on the page has focus.
    const opener = document.activeElement === document.body && dialog.id
      ? document.querySelector(`[aria-controls="${dialog.id}"]`)
      : document.activeElement;
    (tabStops(dialog)[0] ?? dialog).focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;

    const stops = tabStops(event.currentTarget);
    const first = stops[0];
    const last = stops[stops.length - 1];
    const boundary = event.shiftKey ? first : last;
    if (!first || event.target === event.currentTarget || event.target === boundary) {
      event.preventDefault();
      const destination = event.shiftKey ? last : first;
      (destination ?? event.currentTarget).focus();
    }
  };

  return { ref, onKeyDown, tabIndex: -1, role: 'dialog', 'aria-modal': true } as const;
}
