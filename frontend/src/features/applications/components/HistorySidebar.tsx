import { formatDateTime } from '../../../shared/logic/dates';
import { historyLabel } from '../logic/labels';
import { type HistoryEntryResponse } from '../types';
import styles from './HistorySidebar.module.css';

interface HistorySidebarProps {
  history: HistoryEntryResponse[];
  createdAt: string | null;
}

export function HistorySidebar({ history, createdAt }: HistorySidebarProps) {
  return (
    <aside className={styles.sidebar}>
      <h3>History</h3>
      <ol className={styles.timeline}>
        {history.map((change) => (
          <li
            key={change.id}
            data-status={change.field === 'status' ? change.value : undefined}
            data-stage={change.field === 'stage' ? 'set' : undefined}
          >
            <span className={styles.timelineStatus}>
              {historyLabel(change)}
            </span>
            <span className={styles.changedAt}>
              {formatDateTime(change.changedAt)}
            </span>
          </li>
        ))}
      </ol>
      {createdAt && (
        <p className={styles.added}>Added {formatDateTime(createdAt)}</p>
      )}
    </aside>
  );
}
