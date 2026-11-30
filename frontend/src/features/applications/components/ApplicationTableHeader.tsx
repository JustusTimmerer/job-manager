import { classNames } from '../../../shared/styles/classNames';
import type { ResizeStart } from '../hooks/useColumnResize';
import {
  type ColumnKey,
  COLUMNS,
  type Filters,
  type SortState,
} from '../logic/columns';
import styles from './ApplicationTableHeader.module.css';
import { FilterIcon } from './FilterIcon';

interface ApplicationTableHeaderProps {
  sort: SortState | null;
  layoutUnavailable: string | null;
  layoutHint: string | undefined;
  filters: Filters;
  onSort: (key: ColumnKey) => void;
  onFilterMenu: (key: ColumnKey, button: HTMLButtonElement) => void;
  onResizeStart: (key: ColumnKey, start: ResizeStart) => void;
  onResizeReset: (key: ColumnKey) => void;
}

export function ApplicationTableHeader({
  sort,
  layoutUnavailable,
  layoutHint,
  filters,
  onSort,
  onFilterMenu,
  onResizeStart,
  onResizeReset,
}: ApplicationTableHeaderProps) {
  return (
    <thead className={styles.header}>
      <tr>
        {COLUMNS.map((column) => {
          const sorted = sort?.key === column.key ? sort.direction : null;
          const filtered = !!filters[column.key];
          return (
            <th
              key={column.key}
              aria-sort={
                sorted === 'asc'
                  ? 'ascending'
                  : sorted === 'desc'
                    ? 'descending'
                    : undefined
              }
            >
              <div className={styles.headerCell}>
                <button
                  className={styles.sortButton}
                  onClick={() => {
                    if (layoutUnavailable === null) onSort(column.key);
                  }}
                  aria-disabled={layoutUnavailable !== null}
                  aria-describedby={layoutHint}
                  title={layoutUnavailable === null ? 'Sort' : undefined}
                >
                  {column.label}
                  <span
                    className={classNames(
                      styles.sortIndicator,
                      sorted && styles.active,
                    )}
                    aria-hidden="true"
                  >
                    {sorted === 'desc' ? '▼' : '▲'}
                  </span>
                </button>
                <button
                  className={classNames(
                    styles.filterButton,
                    filtered && styles.active,
                  )}
                  data-filter-button
                  aria-label={`Filter ${column.label}`}
                  title={filtered ? 'Filter on' : 'Filter'}
                  onClick={(e) => onFilterMenu(column.key, e.currentTarget)}
                >
                  <FilterIcon />
                </button>
              </div>
              <span
                className={styles.resizer}
                role="separator"
                aria-orientation="vertical"
                aria-label={`Resize ${column.label}`}
                aria-disabled={layoutUnavailable !== null}
                aria-describedby={layoutHint}
                title={
                  layoutUnavailable === null
                    ? 'Drag to resize. Double-click to reset.'
                    : undefined
                }
                onPointerDown={(e) => {
                  if (layoutUnavailable !== null) return;
                  e.preventDefault();
                  onResizeStart(column.key, {
                    handle: e.currentTarget,
                    clientX: e.clientX,
                    pointerId: e.pointerId,
                  });
                }}
                onDoubleClick={() =>
                  layoutUnavailable === null && onResizeReset(column.key)
                }
              />
            </th>
          );
        })}
        <th aria-label="Job ad" />
      </tr>
    </thead>
  );
}
