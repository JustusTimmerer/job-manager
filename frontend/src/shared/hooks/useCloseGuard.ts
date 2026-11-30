import { useState } from 'react';

// A close that no button asked for does nothing while there are unsaved
// changes. The refusal shows until the changes are saved, undone or dropped.
export function useCloseGuard(unsaved: boolean) {
  const [refused, setRefused] = useState(false);
  if (refused && !unsaved) setRefused(false);
  return {
    refused: unsaved && refused,
    dismiss: (close: () => void) => {
      setRefused(unsaved);
      if (!unsaved) close();
    },
    closeNow: (close: () => void) => {
      setRefused(false);
      close();
    },
  };
}
