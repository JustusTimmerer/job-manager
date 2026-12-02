import { useEffect, useId, useRef } from 'react';

import { focusablesIn, keepTabInside } from '../../../shared/logic/focus';
import { useFilterMenuDismiss } from '../hooks/useFilterMenuDismiss';
import type {
  Column,
  ColumnFilter,
  SortDirection,
  SortState,
} from '../logic/columns';
import type { ApplicationResponse } from '../types';
import styles from './ColumnFilterMenu.module.css';
import { DateFilterFields } from './DateFilterFields';
import { ValueFilterList } from './ValueFilterList';

interface ColumnFilterMenuProps {
  column: Column;
  rowsPassingOtherFilters: ApplicationResponse[];
  filter: ColumnFilter | undefined;
  sort: SortState | null;
  sortUnavailable: string | null;
  anchor: DOMRect;
  filterButton: HTMLButtonElement;
  onSort: (direction: SortDirection) => void;
  onChange: (filter: ColumnFilter | undefined) => void;
  onClose: () => void;
}

export function ColumnFilterMenu({
  column,
  rowsPassingOtherFilters,
  filter,
  sort,
  sortUnavailable,
  anchor,
  filterButton,
  onSort,
  onChange,
  onClose,
}: ColumnFilterMenuProps) {
  const menu = useRef<HTMLDivElement>(null);
  const sortHint = useId();

  // A keyboard user starts in the menu, and Escape or Done takes them back
  // to its filter button.
  const closeToButton = () => {
    filterButton.focus();
    onClose();
  };

  useEffect(() => {
    if (menu.current?.contains(document.activeElement)) return;
    focusablesIn(menu.current)[0]?.focus({ preventScroll: true });
  }, []);

  useFilterMenuDismiss(menu, filterButton, onClose);

  const top = anchor.bottom + 6;
  const isDate = column.filter === 'date';
  const sortedBy = sort?.key === column.key ? sort.direction : null;

  return (
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- Tab cycles in the popover.
    <div
      ref={menu}
      className={styles.menu}
      role="dialog"
      aria-label={`Sort and filter ${column.label}`}
      onKeyDown={(e) => keepTabInside(e, menu.current)}
      style={{
        '--menu-top': `${top}px`,
        '--menu-anchor-right': `${anchor.right}px`,
      }}
    >
      <div className={styles.sort}>
        <button
          className={sortedBy === 'asc' ? styles.active : undefined}
          aria-pressed={sortedBy === 'asc'}
          aria-disabled={sortUnavailable !== null}
          aria-describedby={sortUnavailable ? sortHint : undefined}
          onClick={() => {
            if (sortUnavailable === null) onSort('asc');
          }}
        >
          {isDate
            ? 'Oldest first'
            : column.key === 'status'
              ? 'Pipeline order'
              : 'Sort A → Z'}
        </button>
        <button
          className={sortedBy === 'desc' ? styles.active : undefined}
          aria-pressed={sortedBy === 'desc'}
          aria-disabled={sortUnavailable !== null}
          aria-describedby={sortUnavailable ? sortHint : undefined}
          onClick={() => {
            if (sortUnavailable === null) onSort('desc');
          }}
        >
          {isDate
            ? 'Newest first'
            : column.key === 'status'
              ? 'Reverse order'
              : 'Sort Z → A'}
        </button>
        {sortUnavailable && (
          <p id={sortHint} className={styles.sortHint}>
            Sorting cannot change now. {sortUnavailable}
          </p>
        )}
      </div>
      {isDate ? (
        <DateFilterFields
          filter={filter?.kind === 'date' ? filter : undefined}
          onChange={onChange}
        />
      ) : (
        <ValueFilterList
          column={column}
          rows={rowsPassingOtherFilters}
          selected={filter?.kind === 'values' ? filter.values : undefined}
          onChange={onChange}
        />
      )}
      <div className={styles.footer}>
        <button disabled={!filter} onClick={() => onChange(undefined)}>
          Clear filter
        </button>
        <button className={styles.done} onClick={closeToButton}>
          Done
        </button>
      </div>
    </div>
  );
}
