import {
  type MutationState,
  useMutation,
  useMutationState,
} from '@tanstack/react-query';

import { useAnnounce } from '../../../shared/hooks/useAnnounce';
import { offerDownload } from '../../../shared/logic/download';
import { errorMessage } from '../../../shared/logic/errors';
import { settingsApi } from '../api';
import { exportFileName } from '../logic/databaseExport';
import { settingsKeys } from './settingsKeys';

// A transfer outlives the component that started it: its answer is announced
// from here and read from the mutation cache, so a dialog that closes or
// mounts again neither drops nor forgets it.
export function useExportDatabase() {
  const announce = useAnnounce();
  return useMutation({
    mutationKey: settingsKeys.databaseExport,
    mutationFn: settingsApi.exportDatabase,
    onSuccess: (file) => {
      offerDownload(file, exportFileName(new Date()));
      announce('The download of the export started in the window.');
    },
    onError: (error) => announce(`Export failed. ${errorMessage(error)}`),
  });
}

// Everything the page shows came from the replaced database.
export function useImportDatabase(onReplaced: () => void) {
  const announce = useAnnounce();
  return useMutation({
    mutationKey: settingsKeys.databaseImport,
    mutationFn: settingsApi.importDatabase,
    onSuccess: onReplaced,
    onError: (error) => announce(`Import failed. ${errorMessage(error)}`),
  });
}

export function useLatestTransfer(
  mutationKey: readonly string[],
): MutationState | undefined {
  return useMutationState({
    filters: { mutationKey },
    select: (mutation) => mutation.state,
  }).at(-1);
}
