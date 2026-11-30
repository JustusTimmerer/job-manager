import styles from './UnsavedNotice.module.css';

interface UnsavedNoticeProps {
  message: string | null;
}

// The region exists before its text, so the text is announced.
export function UnsavedNotice({ message }: UnsavedNoticeProps) {
  return (
    <p role="status" className={styles.notice}>
      {message}
    </p>
  );
}
