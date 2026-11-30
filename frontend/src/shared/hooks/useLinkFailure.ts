import { type RefObject, useEffect, useState } from 'react';

import { LINK_FAILED, linkMessage } from '../logic/linkEvents';

// A link inside the container that fails to open reports here. The event
// stops at the container, so the page behind does not show it as well.
export function useLinkFailure(container: RefObject<HTMLElement | null>) {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const onFailed = (event: Event) => {
      event.stopPropagation();
      setMessage(linkMessage(event));
    };
    element.addEventListener(LINK_FAILED, onFailed);
    return () => element.removeEventListener(LINK_FAILED, onFailed);
  }, [container]);

  return { message, dismiss: () => setMessage(null) };
}
