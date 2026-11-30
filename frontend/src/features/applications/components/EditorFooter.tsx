import { Spacer } from '../../../shared/components/Spacer';
import { UnsavedNotice } from '../../../shared/components/UnsavedNotice';
import styles from './EditorFooter.module.css';

interface EditorFooterProps {
  communication: boolean;
  canDelete: boolean;
  busy: boolean;
  saving: boolean;
  unsavedMessage: string | null;
  onDelete: () => void;
  onClose: () => void;
}

export function EditorFooter({
  communication,
  canDelete,
  busy,
  saving,
  unsavedMessage,
  onDelete,
  onClose,
}: EditorFooterProps) {
  if (communication) {
    return (
      <>
        <Spacer />
        <UnsavedNotice message={unsavedMessage} />
        <button type="button" onClick={onClose}>
          Close
        </button>
      </>
    );
  }
  return (
    <>
      {canDelete && (
        <button
          type="button"
          className={styles.deleteButton}
          onClick={onDelete}
          disabled={busy}
        >
          Delete
        </button>
      )}
      <Spacer />
      <UnsavedNotice message={unsavedMessage} />
      <button type="button" onClick={onClose}>
        Cancel
      </button>
      <button
        type="submit"
        form="details-form"
        className={styles.saveButton}
        disabled={busy}
      >
        {saving ? 'Saving…' : 'Save'}
      </button>
    </>
  );
}
