import { useId } from 'react';

import { Spacer } from '../../../shared/components/Spacer';
import styles from './AttachFooter.module.css';

interface AttachFooterProps {
  attachUnavailable: string | null;
  attaching: boolean;
  discarding: boolean;
  onDiscard: () => void;
  onLater: () => void;
  onAttach: () => void;
}

export function AttachFooter({
  attachUnavailable,
  attaching,
  discarding,
  onDiscard,
  onLater,
  onAttach,
}: AttachFooterProps) {
  const hint = useId();
  const reason =
    attachUnavailable ?? (attaching ? 'The mail is being attached.' : null);
  return (
    <>
      <button
        type="button"
        onClick={onDiscard}
        disabled={discarding || attaching}
        aria-describedby={attaching ? hint : undefined}
      >
        {discarding ? 'Discarding…' : 'Discard'}
      </button>
      <Spacer />
      <button
        type="button"
        onClick={onLater}
        title="The mail waits in the top bar until you decide"
      >
        Later
      </button>
      {reason && (
        <span id={hint} className={styles.hint}>
          {reason}
        </span>
      )}
      <button
        type="button"
        className={styles.attachButton}
        disabled={attachUnavailable !== null || attaching}
        aria-describedby={attachUnavailable ? hint : undefined}
        onClick={onAttach}
      >
        {attaching ? 'Attaching…' : 'Attach'}
      </button>
    </>
  );
}
