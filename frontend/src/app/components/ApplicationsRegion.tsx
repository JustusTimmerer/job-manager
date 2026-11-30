import type { UseQueryResult } from '@tanstack/react-query';

import { DueMarker } from '../../features/activities/components/DueMarker';
import type { DueInfo } from '../../features/activities/logic/due';
import { ApplicationTable } from '../../features/applications/components/ApplicationTable';
import { NoApplications } from '../../features/applications/components/NoApplications';
import type {
  ColumnFilter,
  ColumnKey,
  Filters,
} from '../../features/applications/logic/columns';
import type { listView } from '../../features/applications/logic/listView';
import type { ApplicationResponse } from '../../features/applications/types';
import { Notice } from '../../shared/components/Notice';
import { QueryError } from '../../shared/components/QueryError';
import { useListChanges } from '../hooks/useListChanges';
import type { useSettingsValues } from '../hooks/useSettingsValues';
import styles from './ApplicationsRegion.module.css';

interface ApplicationsRegionProps {
  query: UseQueryResult<ApplicationResponse[]>;
  applications: ApplicationResponse[];
  list: ReturnType<typeof listView>;
  filters: Filters;
  settings: ReturnType<typeof useSettingsValues>;
  due: Map<number, DueInfo>;
  onFilterChange: (key: ColumnKey, filter: ColumnFilter | undefined) => void;
  onClearAll: () => void;
  onOpen: (id: number) => void;
  onOpenActivity: (applicationId: number, activityId: number) => void;
}

export function ApplicationsRegion({
  query,
  applications,
  list,
  filters,
  settings,
  due,
  onFilterChange,
  onClearAll,
  onOpen,
  onOpenActivity,
}: ApplicationsRegionProps) {
  const changes = useListChanges(applications);

  const loadError = query.isError && (
    <QueryError
      what="The applications"
      error={query.error}
      retrying={query.isFetching}
      onRetry={() => void query.refetch()}
    />
  );
  if (query.isPending)
    return <p className={styles.loading}>Loading applications…</p>;
  if (query.data === undefined) return loadError;
  if (applications.length === 0)
    return (
      <>
        {loadError}
        <NoApplications />
      </>
    );

  return (
    <>
      {loadError}
      {changes.layoutError && (
        <Notice
          kind="error"
          className={styles.notice}
          onDismiss={changes.dismissLayoutError}
        >
          {changes.layoutError}
        </Notice>
      )}
      <ApplicationTable
        rows={list.visible}
        allApplications={list.searched}
        filters={filters}
        sort={settings.sort}
        onSortChange={(sort) => changes.saveLayout('sort', sort)}
        columnWidths={settings.columnWidths}
        layoutUnavailable={settings.unavailable}
        onColumnWidthsChange={(widths) =>
          changes.saveLayout('columnWidths', widths)
        }
        onFilterChange={onFilterChange}
        onOpen={onOpen}
        onStatusChange={changes.changeStatus}
        onStageChange={changes.changeStage}
        rowErrors={changes.rowErrors}
        onDismissRowError={changes.clearRowError}
        renderDueMarker={(applicationId) => {
          const info = due.get(applicationId);
          return (
            info && (
              <DueMarker
                info={info}
                onOpen={(activityId) =>
                  onOpenActivity(applicationId, activityId)
                }
              />
            )
          );
        }}
        preferredLocations={settings.preferredLocations}
        emptyContent={
          <>
            No application matches the filters.{' '}
            <button className={styles.clearButton} onClick={onClearAll}>
              Clear all filters
            </button>
          </>
        }
      />
    </>
  );
}
