import type { UseQueryResult } from '@tanstack/react-query';

import { Notice } from '../../shared/components/Notice';
import { QueryError } from '../../shared/components/QueryError';
import type { PageError } from '../hooks/usePageErrors';
import styles from './PageNotices.module.css';

interface PageNoticesProps {
  errors: PageError[];
  notice: string | null;
  settings: UseQueryResult;
  pendingMails: UseQueryResult;
  agenda: UseQueryResult | null;
  onDismissError: (id: number) => void;
}

export function PageNotices({
  errors,
  notice,
  settings,
  pendingMails,
  agenda,
  onDismissError,
}: PageNoticesProps) {
  return (
    <>
      {errors.map((error) => (
        <Notice
          key={error.id}
          kind="error"
          className={styles.pageNotice}
          onDismiss={() => onDismissError(error.id)}
        >
          {error.message}
        </Notice>
      ))}
      {settings.isError && (
        <QueryError
          what="The settings"
          error={settings.error}
          retrying={settings.isFetching}
          onRetry={() => void settings.refetch()}
          className={styles.pageNotice}
        />
      )}
      {pendingMails.isError && (
        <QueryError
          what="The waiting mails"
          error={pendingMails.error}
          retrying={pendingMails.isFetching}
          onRetry={() => void pendingMails.refetch()}
          className={styles.pageNotice}
        />
      )}
      {agenda?.isError && (
        <QueryError
          what="The due entries"
          error={agenda.error}
          retrying={agenda.isFetching}
          onRetry={() => void agenda.refetch()}
          className={styles.pageNotice}
        />
      )}
      {notice && (
        <Notice kind="success" className={styles.pageNotice}>
          {notice}
        </Notice>
      )}
    </>
  );
}
