import { useIsMutating, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';

import { Notice } from '../../../shared/components/Notice';
import { useFocusWhenHidden } from '../../../shared/hooks/useFocusWhenHidden';
import { errorMessage } from '../../../shared/logic/errors';
import { settingsKeys } from '../hooks/settingsKeys';
import {
  useExportDatabase,
  useImportDatabase,
  useLatestTransfer,
} from '../hooks/useDatabaseTransfer';
import styles from './DatabaseTransfer.module.css';

export const WAIT_FOR_SAVE =
  'Export and import work once the settings are saved.';

export const OVERWRITE_WARNING =
  'You are overwriting the current jobs.db. If you want to keep the ' +
  'current db, export it first.';

interface DatabaseTransferProps {
  onReplaced: () => void;
}

export function DatabaseTransfer({ onReplaced }: DatabaseTransferProps) {
  const exportDatabase = useExportDatabase();
  const importDatabase = useImportDatabase(onReplaced);
  const fileInput = useRef<HTMLInputElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const warningId = useId();
  const [chosen, setChosen] = useState<File | null>(null);
  const importButton = useFocusWhenHidden<HTMLButtonElement>(chosen !== null);
  const lastExport = useLatestTransfer(settingsKeys.databaseExport);
  const lastImport = useLatestTransfer(settingsKeys.databaseImport);
  const queryClient = useQueryClient();
  const exporting = lastExport?.status === 'pending';
  const importing = lastImport?.status === 'pending';
  const running = exporting || importing;
  const forget = (mutationKey: readonly string[]) => {
    const mutations = queryClient.getMutationCache();
    for (const mutation of mutations.findAll({ mutationKey }))
      mutations.remove(mutation);
  };
  // A save closes Settings, so a transfer waits for it.
  const saving = useIsMutating({ mutationKey: settingsKeys.dialogSave }) > 0;
  const [saveRefused, setSaveRefused] = useState(false);
  if (saveRefused && !saving) setSaveRefused(false);
  const unlessSaving = (action: () => void) => {
    if (saving) setSaveRefused(true);
    else action();
  };

  // The choice of a file moves the focus to the question it raises.
  useEffect(() => {
    if (chosen) cancelButton.current?.focus();
  }, [chosen]);

  const startExport = () => exportDatabase.mutate();

  const confirmImport = (file: File) => {
    setChosen(null);
    importDatabase.mutate(file);
  };

  // A disabled button drops the focus to the page.
  return (
    <>
      <p className={styles.hint}>
        Export saves all applications, entries and settings in one file. Import
        replaces all of them with the content of such a file.
      </p>
      <p role="status" className={styles.hint}>
        {saveRefused ? WAIT_FOR_SAVE : null}
      </p>
      <div className={styles.actions}>
        <button
          type="button"
          aria-disabled={running || saving}
          onClick={() =>
            unlessSaving(() => {
              if (!running) startExport();
            })
          }
        >
          {exporting ? 'Exporting…' : 'Export…'}
        </button>
        <button
          ref={importButton}
          type="button"
          aria-disabled={running || chosen !== null || saving}
          onClick={() =>
            unlessSaving(() => {
              if (!running && !chosen) fileInput.current?.click();
            })
          }
        >
          {importing ? 'Importing…' : 'Import…'}
        </button>
        <input
          ref={fileInput}
          type="file"
          aria-label="Database file to import"
          hidden
          onChange={(e) => {
            setChosen(e.target.files?.[0] ?? null);
            e.target.value = '';
          }}
        />
      </div>
      {chosen && (
        <Notice className={styles.notice}>
          <p id={warningId} className={styles.warning}>
            {OVERWRITE_WARNING}
          </p>
          <div className={styles.actions}>
            <button
              ref={cancelButton}
              type="button"
              aria-describedby={warningId}
              onClick={() => setChosen(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={styles.overwrite}
              aria-disabled={running || saving}
              onClick={() =>
                unlessSaving(() => {
                  if (!running) confirmImport(chosen);
                })
              }
            >
              Import {chosen.name}
            </button>
          </div>
        </Notice>
      )}
      {lastExport?.status === 'error' && (
        <Notice
          kind="error"
          className={styles.notice}
          rescueFocus
          onDismiss={() => forget(settingsKeys.databaseExport)}
        >
          Export failed. {errorMessage(lastExport.error)}
        </Notice>
      )}
      {lastImport?.status === 'error' && (
        <Notice
          kind="error"
          className={styles.notice}
          rescueFocus
          onDismiss={() => forget(settingsKeys.databaseImport)}
        >
          Import failed. {errorMessage(lastImport.error)}
        </Notice>
      )}
    </>
  );
}
