import { useEffect } from 'react';

import { focusablesIn } from '../../shared/logic/focus';

function rescueTarget(survivors: Element[]): HTMLElement | null {
  const main = document.querySelector<HTMLElement>('main');
  for (const survivor of survivors) {
    if (main && survivor.contains(main)) return main;
    const focusable = focusablesIn(survivor)[0];
    if (focusable) return focusable;
  }
  return main;
}

// When the focused element leaves the page, for example a removed chip, a
// deleted card or a dismissed notice, the focus moves to the nearest part of
// the page that is still there, not to the document body.
export function useFocusRescue() {
  useEffect(() => {
    let focusPath: Element[] = [];
    const remember = (event: FocusEvent) => {
      focusPath = [];
      let node = event.target instanceof Element ? event.target : null;
      for (; node; node = node.parentElement) focusPath.push(node);
    };
    const rescue = () => {
      const [focused, ...ancestors] = focusPath;
      if (!focused || focused.isConnected) return;
      const active = document.activeElement;
      if (active && active !== document.body) return;
      rescueTarget(
        ancestors.filter((ancestor) => ancestor.isConnected),
      )?.focus();
    };
    const observer = new MutationObserver(rescue);
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('focusin', remember);
    return () => {
      observer.disconnect();
      document.removeEventListener('focusin', remember);
    };
  }, []);
}
