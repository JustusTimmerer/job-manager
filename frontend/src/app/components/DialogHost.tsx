import { useQueryClient, type UseQueryResult } from '@tanstack/react-query';

import { CommunicationTab } from '../../features/activities/components/CommunicationTab';
import { ApplicationEditor } from '../../features/applications/components/ApplicationEditor';
import type { ApplicationResponse } from '../../features/applications/types';
import { DayEntriesDialog } from '../../features/calendar/components/DayEntriesDialog';
import { MailAttachDialog } from '../../features/mail/components/MailAttachDialog';
import { pendingMailKeys } from '../../features/mail/hooks/pendingMailKeys';
import { SettingsDialog } from '../../features/settings/components/SettingsDialog';
import type { ThemeSetting } from '../../features/settings/logic/theme';
import { appKeys } from '../hooks/appKeys';
import { useAppInfo } from '../hooks/useAppInfo';
import type { DialogRequest, OpenDialog } from '../hooks/useDialogQueue';
import { useMailAttached } from '../hooks/useMailAttached';
import { useRefreshSchedule } from '../hooks/useRefreshSchedule';
import { NewEntryDialog } from './NewEntryDialog';

interface DialogHostProps {
  dialog: OpenDialog | null;
  applications: ApplicationResponse[];
  settings: UseQueryResult;
  preferredLocations: string[];
  theme: ThemeSetting;
  onReplace: (key: number, request: DialogRequest) => void;
  onClose: (key: number) => void;
  onNotice: (message: string) => void;
  onDatabaseReplaced: () => void;
}

export function DialogHost({
  dialog,
  applications,
  settings,
  preferredLocations,
  theme,
  onReplace,
  onClose,
  onNotice,
  onDatabaseReplaced,
}: DialogHostProps) {
  const queryClient = useQueryClient();
  const refreshSchedule = useRefreshSchedule();
  const attached = useMailAttached(applications, onNotice);
  const info = useAppInfo();

  if (!dialog) return null;
  const close = () => onClose(dialog.key);

  const mailAttached = (applicationId: number) => {
    attached(applicationId);
    close();
  };

  // A mail that waits again after Later is back in the list. An attach or a
  // discard reads the list in its own mutation.
  const closeMail = () => {
    void queryClient.invalidateQueries({ queryKey: pendingMailKeys.list });
    close();
  };

  const afterApplicationChange = (keepOpen = false) => {
    refreshSchedule();
    if (!keepOpen) close();
  };

  // A save of the theme can change what the window reports about the system
  // theme.
  const settingsSaved = () => {
    void queryClient.invalidateQueries({ queryKey: appKeys.info });
    close();
  };

  switch (dialog.type) {
    case 'editor':
      return (
        <ApplicationEditor
          key={dialog.key}
          state={dialog.state}
          applications={applications}
          onSaved={afterApplicationChange}
          onDeleted={afterApplicationChange}
          onOpenExisting={(id) =>
            onReplace(dialog.key, {
              type: 'editor',
              state: { mode: 'edit', id },
            })
          }
          renderCommunication={(
            applicationId,
            focusActivityId,
            onUnsavedChange,
          ) => (
            <CommunicationTab
              applicationId={applicationId}
              focusActivityId={focusActivityId}
              onChanged={refreshSchedule}
              onUnsavedChange={onUnsavedChange}
            />
          )}
          onClose={close}
        />
      );
    case 'mail':
      return (
        <MailAttachDialog
          key={dialog.key}
          mail={dialog.mail}
          applications={applications}
          onAttached={mailAttached}
          onDiscarded={close}
          onClose={closeMail}
        />
      );
    case 'settings':
      return (
        <SettingsDialog
          key={dialog.key}
          settingsQuery={settings}
          preferredLocations={preferredLocations}
          theme={theme}
          applications={applications}
          extensionDirectory={info.data?.extensionDirectory}
          systemDark={info.data?.systemDark}
          onSaved={settingsSaved}
          onDatabaseReplaced={onDatabaseReplaced}
          onClose={close}
        />
      );
    case 'day':
      return (
        <DayEntriesDialog
          key={dialog.key}
          date={dialog.date}
          month={dialog.month}
          onOpen={(item) =>
            onReplace(dialog.key, {
              type: 'editor',
              state: {
                mode: 'edit',
                id: item.applicationId,
                tab: 'communication',
                activityId: item.id,
              },
            })
          }
          onClose={close}
        />
      );
    case 'entry':
      return (
        <NewEntryDialog
          key={dialog.key}
          date={dialog.date}
          applications={applications}
          onAdded={refreshSchedule}
          onClose={close}
        />
      );
  }
}
