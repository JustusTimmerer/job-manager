import { errorMessage } from '../logic/errors';
import { Notice } from './Notice';
import styles from './QueryError.module.css';

interface QueryErrorProps {
  what: string;
  error: unknown;
  retrying: boolean;
  onRetry: () => void;
  className?: string;
}

export function QueryError({
  what,
  error,
  retrying,
  onRetry,
  className,
}: QueryErrorProps) {
  return (
    <Notice kind="error" className={className}>
      {what} could not be loaded. {errorMessage(error)}{' '}
      <button
        type="button"
        className={styles.retry}
        disabled={retrying}
        onClick={onRetry}
      >
        {retrying ? 'Retrying…' : 'Retry'}
      </button>
    </Notice>
  );
}
