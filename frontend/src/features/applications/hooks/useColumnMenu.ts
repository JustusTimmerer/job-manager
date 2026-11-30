import { useCallback, useState } from 'react';

import type { ColumnKey } from '../logic/columns';

interface OpenColumnMenu {
  key: ColumnKey;
  button: HTMLButtonElement;
  anchor: DOMRect;
}

// A click on the filter button of the open menu closes it. A click on another
// filter button opens that menu instead.
export function useColumnMenu() {
  const [menu, setMenu] = useState<OpenColumnMenu | null>(null);
  // Stable, because the listeners of the open menu depend on it.
  const closeMenu = useCallback(() => setMenu(null), []);
  const toggleMenu = (key: ColumnKey, button: HTMLButtonElement) =>
    setMenu((current) =>
      current?.key === key
        ? null
        : { key, button, anchor: button.getBoundingClientRect() },
    );
  return { menu, toggleMenu, closeMenu };
}
