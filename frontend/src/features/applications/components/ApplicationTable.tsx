import { type ReactNode, useId } from 'react';

import { useColumnMenu } from '../hooks/useColumnMenu';
import { useColumnResize } from '../hooks/useColumnResize';
import {
  applyFilters,
  columnByKey,
  type ColumnFilter,
  type ColumnKey,
  COLUMNS,
  type ColumnWidths,
  type Filters,
  nextHeaderSort,
  nextMenuSort,
  type SortState,
} from '../logic/columns';
import type { ApplicationResponse, Stage, Status } from '../types';
import styles from './ApplicationTable.module.css';
import { ApplicationTableBody } from './ApplicationTableBody';
import { ApplicationTableHeader } from './ApplicationTableHeader';
import { ColumnFilterMenu } from './ColumnFilterMenu';

interface ApplicationTableProps {
  rows: ApplicationResponse[];
  allApplications: ApplicationResponse[];
  filters: Filters;
  sort: SortState | null;
  columnWidths: ColumnWidths;
  layoutUnavailable: string | null;
  onColumnWidthsChange: (widths: ColumnWidths) => void;
  onSortChange: (sort: SortState | null) => void;
  onFilterChange: (key: ColumnKey, filter: ColumnFilter | undefined) => void;
  onOpen: (id: number) => void;
  onStatusChange: (id: number, status: Status) => void;
  onStageChange: (id: number, stage: Stage | null) => void;
  rowErrors: Record<number, string>;
  onDismissRowError: (id: number) => void;
  renderDueMarker: (applicationId: number) => ReactNode;
  preferredLocations: string[];
  emptyContent: ReactNode;
}

export function ApplicationTable({
  rows,
  allApplications,
  filters,
  sort,
  columnWidths,
  layoutUnavailable,
  onColumnWidthsChange,
  onSortChange,
  onFilterChange,
  onOpen,
  onStatusChange,
  onStageChange,
  rowErrors,
  onDismissRowError,
  renderDueMarker,
  preferredLocations,
  emptyContent,
}: ApplicationTableProps) {
  const { menu, toggleMenu, closeMenu } = useColumnMenu();
  const { widthOf, totalWidth, startResize, resetWidth } = useColumnResize(
    columnWidths,
    onColumnWidthsChange,
    styles.resizing,
  );

  const menuColumn = menu && columnByKey(menu.key);
  const layoutHint = useId();

  return (
    <>
      {layoutUnavailable && (
        <p id={layoutHint} className={styles.layoutHint}>
          Sorting and column widths cannot change now. {layoutUnavailable}
        </p>
      )}
      <table
        className={styles.table}
        aria-label="Applications"
        style={{ '--table-min-width': `${totalWidth}px` }}
      >
        <colgroup>
          {COLUMNS.map((column) => (
            <col
              key={column.key}
              style={{ '--column-width': `${widthOf(column.key)}px` }}
            />
          ))}
          <col />
        </colgroup>
        <ApplicationTableHeader
          sort={sort}
          layoutUnavailable={layoutUnavailable}
          layoutHint={layoutUnavailable === null ? undefined : layoutHint}
          filters={filters}
          onSort={(key) => onSortChange(nextHeaderSort(sort, key))}
          onFilterMenu={toggleMenu}
          onResizeStart={startResize}
          onResizeReset={resetWidth}
        />
        <ApplicationTableBody
          rows={rows}
          emptyContent={emptyContent}
          rowErrors={rowErrors}
          onDismissRowError={onDismissRowError}
          renderDueMarker={renderDueMarker}
          preferredLocations={preferredLocations}
          onOpen={onOpen}
          onStatusChange={onStatusChange}
          onStageChange={onStageChange}
        />
      </table>

      {menu && menuColumn && (
        <ColumnFilterMenu
          key={menu.key}
          column={menuColumn}
          rowsPassingOtherFilters={applyFilters(
            allApplications,
            filters,
            menu.key,
          )}
          filter={filters[menu.key]}
          sort={sort}
          sortUnavailable={layoutUnavailable}
          anchor={menu.anchor}
          filterButton={menu.button}
          onSort={(direction) =>
            onSortChange(nextMenuSort(sort, menu.key, direction))
          }
          onChange={(filter) => onFilterChange(menu.key, filter)}
          onClose={closeMenu}
        />
      )}
    </>
  );
}
