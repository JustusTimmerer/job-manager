import { useState } from 'react';

import { useAnnounce } from './useAnnounce';

export type CopyOutcome = 'copied' | 'failed';

interface CopyMessages {
  copied: string;
  failed: string;
}

export function useCopyText(messages: CopyMessages) {
  const announce = useAnnounce();
  const [outcome, setOutcome] = useState<CopyOutcome | null>(null);

  const copy = (text: string) =>
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(
        () => {
          setOutcome('copied');
          announce(messages.copied);
        },
        () => {
          setOutcome('failed');
          announce(messages.failed);
        },
      );

  return { outcome, copy };
}
