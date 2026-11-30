import { useCallback, useEffect, useState } from 'react';

import { useAgenda } from '../../features/activities/hooks/useActivities';
import { usePendingDone } from '../../features/activities/hooks/useActivityChanges';
import { dueByApplication } from '../../features/activities/logic/due';
import { StatusFilterTabs } from '../../features/applications/components/StatusFilterTabs';
import { usePendingApplicationChanges } from '../../features/applications/hooks/useApplicationChanges';
import { useApplications } from '../../features/applications/hooks/useApplications';
import { listView } from '../../features/applications/logic/listView';
import {
  activeStatusTab,
  statusTabFilter,
} from '../../features/applications/logic/statusTabs';
import { usePendingMails } from '../../features/mail/hooks/usePendingMails';
import { watchDatabaseReplacement } from '../../shared/api/databaseGeneration';
import { DropRefusalContext } from '../../shared/hooks/useDropRefusal';
import { useMinuteClock } from '../../shared/hooks/useMinuteClock';
import { useTimedMessage } from '../../shared/hooks/useTimedMessage';
import { startOfDay } from '../../shared/logic/dates';
import { useDialogQueue } from '../hooks/useDialogQueue';
import { useExternalLinks } from '../hooks/useExternalLinks';
import { useFocusRescue } from '../hooks/useFocusRescue';
import { useListState } from '../hooks/useListState';
import { useMailDrop } from '../hooks/useMailDrop';
import { usePageErrors } from '../hooks/usePageErrors';
import { useSettingsValues } from '../hooks/useSettingsValues';
import { useThemeSync } from '../hooks/useThemeSync';
import styles from './App.module.css';
import { DialogHost } from './DialogHost';
import { MainRegion } from './MainRegion';
import { PageNotices } from './PageNotices';
import { StatusBar } from './StatusBar';
import { TopBar, type View } from './TopBar';

// The page then reads everything again from the new database.
const reloadPage = () => window.location.reload();

export function App() {
  const [view, setView] = useState<View>('list');
  const { search, setSearch, filters, setFilter, clearAll } = useListState();
  const { errors, report, dismiss } = usePageErrors();
  // Stable, because the dialog queue and its event stream depend on it.
  const reportQueueError = useCallback(
    (message: string) =>
      report(`A job ad or a mail could not be taken. ${message}`),
    [report],
  );
  const [notice, setNotice] = useTimedMessage(5000);
  const now = useMinuteClock();
  const applicationsQuery = useApplications();
  const showPendingChanges = usePendingApplicationChanges();
  const settings = useSettingsValues();
  const agenda = useAgenda(startOfDay(now));
  const showPendingDone = usePendingDone();
  const pendingMails = usePendingMails();
  const dialogs = useDialogQueue(reportQueueError);
  const drop = useMailDrop(() => !dialogs.isOpen(), report);
  useEffect(() => watchDatabaseReplacement(reloadPage), []);
  useThemeSync(settings.theme, settings.query.isSuccess);
  useFocusRescue();
  useExternalLinks(report);

  const applications = (applicationsQuery.data ?? []).map(showPendingChanges);
  const list = listView(
    applications,
    search,
    filters,
    settings.sort,
    settings.preferredLocations,
  );
  const due = dueByApplication((agenda.data ?? []).map(showPendingDone), now);

  return (
    <div
      className={styles.app}
      onDragOver={drop.onDragOver}
      onDragLeave={drop.onDragLeave}
      onDrop={drop.onDrop}
    >
      <TopBar
        view={view}
        pendingMails={pendingMails}
        settingsUnavailable={
          settings.query.isPending ? settings.unavailable : null
        }
        search={search}
        onViewChange={setView}
        onOpenPendingMail={(mail) => dialogs.open({ type: 'mail', mail })}
        onError={report}
        onSearchChange={setSearch}
        onOpenSettings={() => dialogs.open({ type: 'settings' })}
        onNewApplication={() =>
          dialogs.open({
            type: 'editor',
            state: { mode: 'create', initial: {}, fromExtension: false },
          })
        }
      />

      {view === 'list' && (
        <StatusFilterTabs
          activeTab={activeStatusTab(filters)}
          counts={list.tabCounts}
          summary={list.summary}
          onSelect={(tab) => setFilter('status', statusTabFilter(tab))}
          onClearAll={clearAll}
        />
      )}

      <PageNotices
        errors={errors}
        notice={notice}
        settings={settings.query}
        pendingMails={pendingMails}
        agenda={view === 'list' ? agenda : null}
        onDismissError={dismiss}
      />

      <MainRegion
        view={view}
        now={now}
        applicationsQuery={applicationsQuery}
        applications={applications}
        list={list}
        filters={filters}
        settings={settings}
        due={due}
        dialogs={dialogs}
        onFilterChange={setFilter}
        onClearAll={clearAll}
      />

      <StatusBar />

      {drop.dragging && (
        <div className={styles.dropOverlay}>
          Drop mail files to attach them to an application
        </div>
      )}

      <DropRefusalContext value="Close the dialog to drop mail files here.">
        <DialogHost
          dialog={dialogs.dialog}
          applications={applications}
          settings={settings.query}
          preferredLocations={settings.preferredLocations}
          theme={settings.theme}
          onReplace={dialogs.replace}
          onClose={dialogs.close}
          onNotice={setNotice}
          onDatabaseReplaced={reloadPage}
        />
      </DropRefusalContext>
    </div>
  );
}
