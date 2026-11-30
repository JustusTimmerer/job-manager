import type { UseQueryResult } from '@tanstack/react-query';

import type { DueInfo } from '../../features/activities/logic/due';
import type { EditorState } from '../../features/applications/components/ApplicationEditor';
import type {
  ColumnFilter,
  ColumnKey,
  Filters,
} from '../../features/applications/logic/columns';
import type { listView } from '../../features/applications/logic/listView';
import type { ApplicationResponse } from '../../features/applications/types';
import { CalendarView } from '../../features/calendar/components/CalendarView';
import { Notice } from '../../shared/components/Notice';
import { tabId } from '../../shared/components/TabList';
import { useCalendarActions } from '../hooks/useCalendarActions';
import type { useDialogQueue } from '../hooks/useDialogQueue';
import type { useSettingsValues } from '../hooks/useSettingsValues';
import { ApplicationsRegion } from './ApplicationsRegion';
import styles from './MainRegion.module.css';
import { type View, VIEW_PANEL } from './TopBar';

interface MainRegionProps {
  view: View;
  now: Date;
  applicationsQuery: UseQueryResult<ApplicationResponse[]>;
  applications: ApplicationResponse[];
  list: ReturnType<typeof listView>;
  filters: Filters;
  settings: ReturnType<typeof useSettingsValues>;
  due: Map<number, DueInfo>;
  dialogs: ReturnType<typeof useDialogQueue>;
  onFilterChange: (key: ColumnKey, filter: ColumnFilter | undefined) => void;
  onClearAll: () => void;
}

export function MainRegion({
  view,
  now,
  applicationsQuery,
  applications,
  list,
  filters,
  settings,
  due,
  dialogs,
  onFilterChange,
  onClearAll,
}: MainRegionProps) {
  const calendar = useCalendarActions(applicationsQuery, applications, dialogs);

  const openEditor = (state: EditorState) =>
    dialogs.open({ type: 'editor', state });
  const openActivity = (applicationId: number, activityId: number) =>
    openEditor({
      mode: 'edit',
      id: applicationId,
      tab: 'communication',
      activityId,
    });

  return (
    <main className={styles.content} tabIndex={-1}>
      <div
        role="tabpanel"
        id={VIEW_PANEL}
        aria-labelledby={tabId('view', view)}
      >
        {view === 'calendar' && calendar.error && (
          <Notice
            kind="error"
            className={styles.notice}
            onDismiss={calendar.dismissError}
          >
            {calendar.error}
          </Notice>
        )}
        {view === 'calendar' ? (
          <CalendarView
            now={now}
            onOpen={(item) => openActivity(item.applicationId, item.id)}
            onCreate={calendar.createEntry}
            onShowDay={(date, month) =>
              dialogs.open({ type: 'day', date, month })
            }
            onToggleDone={calendar.toggleDone}
          />
        ) : (
          <ApplicationsRegion
            query={applicationsQuery}
            applications={applications}
            list={list}
            filters={filters}
            settings={settings}
            due={due}
            onFilterChange={onFilterChange}
            onClearAll={onClearAll}
            onOpen={(id) => openEditor({ mode: 'edit', id })}
            onOpenActivity={openActivity}
          />
        )}
      </div>
    </main>
  );
}
