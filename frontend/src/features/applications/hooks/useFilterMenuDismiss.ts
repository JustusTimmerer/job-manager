import { type RefObject, useEffect } from 'react';

// The menu closes on a click outside it, a scroll or resize of the page, and
// Escape. Escape takes the focus back to the filter button.
export function useFilterMenuDismiss(
  menu: RefObject<HTMLDivElement | null>,
  filterButton: HTMLButtonElement,
  onClose: () => void,
) {
  useEffect(() => {
    const onPointer = (e: MouseEvent) => {
      const target = e.target;
      if (
        target instanceof Element &&
        (menu.current?.contains(target) ||
          target.closest('[data-filter-button]'))
      )
        return;
      onClose();
    };
    const onScroll = (e: Event) => {
      if (!(e.target instanceof Node && menu.current?.contains(e.target)))
        onClose();
    };
    // An Escape in a dialog that opened over the menu belongs to the dialog.
    const onKey = (e: KeyboardEvent) => {
      const target = e.target;
      if (e.key !== 'Escape' || !(target instanceof Node)) return;
      if (!menu.current?.contains(target) && !filterButton.contains(target))
        return;
      filterButton.focus();
      onClose();
    };
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onClose);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onClose);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu, onClose, filterButton]);
}
