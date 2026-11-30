import { classNames } from '../../../shared/styles/classNames';
import { STATUS_LABELS } from '../logic/labels';
import type { StatusTab } from '../logic/statusTabs';
import { STATUSES } from '../types';
import styles from './StatusFilterTabs.module.css';

interface StatusFilterTabsProps {
  activeTab: StatusTab | null;
  counts: Record<StatusTab, number>;
  summary: { shown: number; total: number; clearLabel: string } | null;
  onSelect: (tab: StatusTab) => void;
  onClearAll: () => void;
}

export function StatusFilterTabs({
  activeTab,
  counts,
  summary,
  onSelect,
  onClearAll,
}: StatusFilterTabsProps) {
  return (
    <div className={styles.filters} role="group" aria-label="Filter by status">
      {(['all', ...STATUSES] as const).map((tab) => (
        <button
          key={tab}
          className={classNames(
            styles.filter,
            activeTab === tab && styles.active,
          )}
          data-status={tab}
          aria-pressed={activeTab === tab}
          onClick={() => onSelect(tab)}
        >
          {tab === 'all' ? 'All' : STATUS_LABELS[tab]}
          <span className={styles.count}>{counts[tab]}</span>
        </button>
      ))}
      <span className={summary ? styles.summary : undefined}>
        {/* Exists before the count, so a new count is announced. */}
        <span role="status">
          {summary && `Showing ${summary.shown} of ${summary.total}`}
        </span>
        {summary && (
          <button className={styles.clearButton} onClick={onClearAll}>
            {summary.clearLabel}
          </button>
        )}
      </span>
    </div>
  );
}
