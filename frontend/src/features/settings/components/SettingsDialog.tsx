import { useIsMutating, type UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';

import { Dialog } from '../../../shared/components/Dialog';
import { Notice } from '../../../shared/components/Notice';
import { Spacer } from '../../../shared/components/Spacer';
import { UnsavedNotice } from '../../../shared/components/UnsavedNotice';
import { useAnnounce } from '../../../shared/hooks/useAnnounce';
import { useCloseGuard } from '../../../shared/hooks/useCloseGuard';
import { errorMessage } from '../../../shared/logic/errors';
import { unsavedChanges } from '../../../shared/logic/unsaved';
import type { ApplicationResponse } from '../../applications/types';
import { settingsKeys } from '../hooks/settingsKeys';
import { useSaveSettings } from '../hooks/useSettings';
import { useSettingsDrafts } from '../hooks/useSettingsDrafts';
import { uniqueLocations } from '../logic/preferredLocations';
import { applyTheme, type ThemeSetting } from '../logic/theme';
import { DatabaseTransfer } from './DatabaseTransfer';
import { ExtensionGuide } from './ExtensionGuide';
import { OutlookAddinSwitch } from './OutlookAddinSwitch';
import styles from './SettingsDialog.module.css';
import { StoredSettingsSections } from './StoredSettingsSections';
import { UnreadSettings } from './UnreadSettings';

const CLOSE_WAITS = 'Settings close once the export or import has finished.';
const SAVE_WAITS = 'Save works once the export or import has finished.';

interface SettingsDialogProps {
  // Without a successful read, the stored settings stay out of reach, so no
  // save can overwrite them with defaults. The database stays in reach.
  settingsQuery: UseQueryResult;
  preferredLocations: string[];
  theme: ThemeSetting;
  applications: ApplicationResponse[];
  extensionDirectory: string | null | undefined;
  systemDark: boolean | null | undefined;
  onSaved: () => void;
  onDatabaseReplaced: () => void;
  onClose: () => void;
}

export function SettingsDialog({
  settingsQuery,
  preferredLocations,
  theme: savedTheme,
  applications,
  extensionDirectory,
  systemDark,
  onSaved,
  onDatabaseReplaced,
  onClose,
}: SettingsDialogProps) {
  const drafts = useSettingsDrafts(preferredLocations, savedTheme, systemDark);
  const saveSettings = useSaveSettings();
  const announce = useAnnounce();
  const readable = settingsQuery.isSuccess;
  const guard = useCloseGuard(readable && drafts.unsaved);
  const transferring =
    useIsMutating({ mutationKey: settingsKeys.databaseTransfer }) > 0;
  const [waitNote, setWaitNote] = useState<string | null>(null);
  if (waitNote && !transferring) setWaitNote(null);

  // The theme previews at once, so closing without saving restores it. The
  // answer of an export or import shows in this dialog, so it stays open
  // until the answer has come.
  const close = () => {
    if (transferring) {
      setWaitNote(CLOSE_WAITS);
      return;
    }
    if (readable) applyTheme(savedTheme);
    onClose();
  };

  // A save closes the dialog, so it waits for a running transfer. A transfer
  // in turn waits for a running save.
  const save = () => {
    if (transferring) {
      setWaitNote(SAVE_WAITS);
      return;
    }
    saveSettings.mutate(
      {
        preferredLocations: uniqueLocations(drafts.effective),
        theme: drafts.theme,
      },
      {
        onSuccess: () => {
          announce('Settings saved.');
          onSaved();
        },
      },
    );
  };

  return (
    <Dialog
      label="Settings"
      heading="Settings"
      width="narrow"
      notices={
        saveSettings.error && (
          <Notice kind="error" rescueFocus>
            {errorMessage(saveSettings.error)}
          </Notice>
        )
      }
      footer={
        <>
          <Spacer />
          <UnsavedNotice
            message={guard.refused ? unsavedChanges('Cancel') : waitNote}
          />
          <button type="button" aria-disabled={transferring} onClick={close}>
            Cancel
          </button>
          {readable && (
            <button
              type="button"
              className={styles.saveButton}
              onClick={save}
              disabled={saveSettings.isPending}
              aria-disabled={transferring}
            >
              {saveSettings.isPending ? 'Saving…' : 'Save'}
            </button>
          )}
        </>
      }
      onClose={close}
      onDismiss={() => guard.dismiss(close)}
    >
      {readable ? (
        <StoredSettingsSections
          theme={drafts.theme}
          locations={drafts.locations}
          effectiveLocations={drafts.effective}
          draft={drafts.draft}
          applications={applications}
          onThemeChange={drafts.chooseTheme}
          onDraftChange={drafts.setDraft}
          onAdd={drafts.addLocations}
          onRemove={drafts.removeLocation}
        />
      ) : (
        <UnreadSettings settingsQuery={settingsQuery} />
      )}
      <section className={styles.section}>
        <h3>Chrome extension</h3>
        <ExtensionGuide directory={extensionDirectory} />
      </section>
      <section className={styles.section}>
        <h3>Outlook add-in</h3>
        <OutlookAddinSwitch />
      </section>
      <section className={styles.section}>
        <h3>Database</h3>
        <DatabaseTransfer onReplaced={onDatabaseReplaced} />
      </section>
    </Dialog>
  );
}
