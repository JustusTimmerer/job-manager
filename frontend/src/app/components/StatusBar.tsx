import { errorMessage } from '../../shared/logic/errors';
import { useAppInfo } from '../hooks/useAppInfo';
import styles from './StatusBar.module.css';

export function StatusBar() {
  const info = useAppInfo();
  if (info.isPending)
    return (
      <footer className={styles.statusbar}>Loading the database path…</footer>
    );
  return (
    <footer className={styles.statusbar}>
      {info.isError ? (
        <span role="alert">
          The database path could not be read. {errorMessage(info.error)}{' '}
          <button
            type="button"
            className={styles.retry}
            disabled={info.isFetching}
            onClick={() => void info.refetch()}
          >
            Retry
          </button>
        </span>
      ) : (
        `Database: ${info.data.databasePath}`
      )}
    </footer>
  );
}
