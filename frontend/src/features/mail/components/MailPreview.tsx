import { formatDateTime } from '../../../shared/logic/dates';
import type { PendingMailResponse } from '../types';
import styles from './MailPreview.module.css';

interface MailPreviewProps {
  mail: PendingMailResponse;
}

function sender({ from, fromName }: PendingMailResponse) {
  return fromName && from ? `${fromName} <${from}>` : (fromName ?? from);
}

export function MailPreview({ mail }: MailPreviewProps) {
  return (
    <section className={styles.preview} aria-label="Mail preview">
      <div className={styles.subject}>{mail.subject}</div>
      <div className={styles.meta}>
        {mail.direction === 'outgoing' ? 'To' : 'From'}:{' '}
        {mail.direction === 'outgoing' ? mail.to : sender(mail)}
      </div>
      <div className={styles.meta}>{formatDateTime(mail.date)}</div>
      {mail.attachmentNames.length > 0 && (
        <div className={styles.meta}>
          Attachments: {mail.attachmentNames.join(', ')}
        </div>
      )}
      <div className={styles.previewText}>{mail.bodyText ?? '(no text)'}</div>
    </section>
  );
}
