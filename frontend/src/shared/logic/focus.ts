const FOCUSABLE = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export function focusablesIn(container: Element | null) {
  return Array.from(
    container?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [],
  ).filter((element) => !element.closest('[hidden]'));
}

// The element that had the focus before, or the main region when it is gone.
export function returnFocus(opener: Element | null) {
  if (
    opener instanceof HTMLElement &&
    opener !== document.body &&
    opener.isConnected
  )
    opener.focus();
  else document.querySelector<HTMLElement>('main')?.focus();
}

interface TabKey {
  key: string;
  shiftKey: boolean;
  preventDefault: () => void;
}

// Tab and Shift+Tab cycle through the container instead of leaving it. The
// cycle wraps where no tab stop lies further in that direction, also from an
// element that is no tab stop itself, such as a focused heading.
export function keepTabInside(event: TabKey, container: Element | null) {
  if (event.key !== 'Tab') return;
  const active = document.activeElement;
  if (!active) return;
  const focusables = focusablesIn(container);
  const direction = event.shiftKey
    ? Node.DOCUMENT_POSITION_PRECEDING
    : Node.DOCUMENT_POSITION_FOLLOWING;
  const hasNext = focusables.some(
    (element) =>
      element !== active &&
      (active.compareDocumentPosition(element) & direction) !== 0,
  );
  if (hasNext) return;
  const target = event.shiftKey ? focusables.at(-1) : focusables[0];
  if (!target) return;
  event.preventDefault();
  target.focus();
}
