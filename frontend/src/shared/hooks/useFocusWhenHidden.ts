import { useEffect, useRef } from 'react';

// A control that disappears with the focus leaves it on the page body. Once
// `shown` turns false, the returned target takes the focus from there.
export function useFocusWhenHidden<Target extends HTMLElement>(shown: boolean) {
  const target = useRef<Target>(null);
  const wasShown = useRef(shown);
  useEffect(() => {
    const active = document.activeElement;
    const focusLost = active === null || active === document.body;
    if (wasShown.current && !shown && focusLost) target.current?.focus();
    wasShown.current = shown;
  }, [shown]);
  return target;
}
