import { useAnnounce } from '../../../shared/hooks/useAnnounce';
import { activitiesApi } from '../api';
import { useOpenActivityFile } from '../hooks/useActivityChanges';
import type { ActivityFileResponse } from '../types';
import styles from './ActivityFiles.module.css';

interface ActivityFilesProps {
  original: ActivityFileResponse | undefined;
  attachments: string[];
  onError: (failure: unknown) => void;
}

export function ActivityFiles({
  original,
  attachments,
  onError,
}: ActivityFilesProps) {
  const openFile = useOpenActivityFile();
  const announce = useAnnounce();
  return (
    <div className={styles.files}>
      {original && (
        <button
          className={styles.fileButton}
          disabled={openFile.isPending}
          onClick={() =>
            openFile.mutate(original.id, {
              onSuccess: () =>
                announce('The original mail opens in your mail program.'),
              onError,
            })
          }
          title="Opens the original mail in your mail program"
        >
          Open original mail
        </button>
      )}
      {original && (
        <a
          className={styles.fileButton}
          href={activitiesApi.fileUrl(original.id)}
          download={original.fileName}
        >
          Save .{original.fileName.split('.').pop()}
        </a>
      )}
      {attachments.length > 0 && (
        <span className={styles.attachments}>
          Attachments in the mail: {attachments.join(', ')}
        </span>
      )}
    </div>
  );
}
