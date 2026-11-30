import { useEffect } from 'react';

import { installExternalLinkHandler } from '../../features/links/logic/externalLinks';
import { useAnnounce } from '../../shared/hooks/useAnnounce';
import {
  LINK_FAILED,
  LINK_OPENED,
  linkMessage,
} from '../../shared/logic/linkEvents';

// Web links of the page open in the browser. A failure that no dialog showed
// goes to the page.
export function useExternalLinks(onFailed: (message: string) => void) {
  const announce = useAnnounce();
  useEffect(() => {
    const uninstall = installExternalLinkHandler(document);
    const opened = (event: Event) => {
      const message = linkMessage(event);
      if (message) announce(message);
    };
    const failed = (event: Event) => {
      const message = linkMessage(event);
      if (message) onFailed(message);
    };
    document.addEventListener(LINK_OPENED, opened);
    document.addEventListener(LINK_FAILED, failed);
    return () => {
      uninstall();
      document.removeEventListener(LINK_OPENED, opened);
      document.removeEventListener(LINK_FAILED, failed);
    };
  }, [announce, onFailed]);
}
