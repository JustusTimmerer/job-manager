import type { UseQueryResult } from '@tanstack/react-query';

import { QueryError } from '../../../shared/components/QueryError';
import styles from './UnreadSettings.module.css';

interface UnreadSettingsProps {
  settingsQuery: UseQueryResult;
}

export function UnreadSettings({ settingsQuery }: UnreadSettingsProps) {
  if (settingsQuery.isPending)
    return <p className={styles.hint}>Reading the settings…</p>;
  return (
    <section className={styles.section}>
      <QueryError
        what="The settings"
        error={settingsQuery.error}
        retrying={settingsQuery.isFetching}
        onRetry={() => void settingsQuery.refetch()}
      />
      <p className={styles.hint}>
        Appearance and preferred locations can change once the settings are
        read. The database can be exported and imported below.
      </p>
    </section>
  );
}
