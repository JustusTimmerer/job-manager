import { useQueryClient } from '@tanstack/react-query';

import { useImportMail } from '../../features/activities/hooks/useActivityChanges';
import {
  isMailFile,
  leftOutFiles,
} from '../../features/activities/logic/mailFiles';
import { pendingMailKeys } from '../../features/mail/hooks/pendingMailKeys';
import { useAnnounce } from '../../shared/hooks/useAnnounce';
import { useFileDrop } from '../../shared/hooks/useFileDrop';
import { errorMessage } from '../../shared/logic/errors';

// A dropped mail waits on the server until the user picks its application.
// The list of pending mails is read again here too, because the server event
// that also says so can miss while the event stream reconnects.
export function useMailDrop(
  accepts: () => boolean,
  onError: (message: string) => void,
) {
  const importMail = useImportMail();
  const announce = useAnnounce();
  const queryClient = useQueryClient();

  const importFiles = async (files: File[]) => {
    const mails = files.filter(isMailFile);
    if (mails.length === 0) {
      onError('Only mail files (.msg or .eml) can be dropped here.');
      return;
    }
    const leftOut = leftOutFiles(files);
    if (leftOut) onError(leftOut);
    let imported = false;
    for (const file of mails) {
      try {
        await importMail.mutateAsync({ file });
        imported = true;
        announce(`${file.name} waits for its application.`);
      } catch (failure) {
        onError(`${file.name}: ${errorMessage(failure)}`);
      }
    }
    if (imported)
      await queryClient.invalidateQueries({ queryKey: pendingMailKeys.list });
  };

  return useFileDrop({ onFiles: (files) => void importFiles(files), accepts });
}
