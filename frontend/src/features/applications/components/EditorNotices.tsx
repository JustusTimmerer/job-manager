import type { ReactNode } from 'react';

import { Notice } from '../../../shared/components/Notice';
import { formatDate } from '../../../shared/logic/dates';
import { errorMessage } from '../../../shared/logic/errors';
import { STATUS_LABELS } from '../logic/labels';
import { type ApplicationResponse } from '../types';
import styles from './EditorNotices.module.css';

interface EditorNoticesProps {
  loading: boolean;
  duplicate: ApplicationResponse | undefined;
  loadError: ReactNode;
  invalid: string | null;
  failure: Error | null;
  onOpenExisting: (id: number) => void;
}

export function EditorNotices({
  loading,
  duplicate,
  loadError,
  invalid,
  failure,
  onOpenExisting,
}: EditorNoticesProps) {
  return (
    <>
      {loading && <p className={styles.loading}>Loading the application…</p>}
      {/* The region exists before the warning, so the warning is announced. */}
      <div role="status">
        {duplicate && (
          <Notice>
            You already saved this job ad on {formatDate(duplicate.createdAt)} (
            {STATUS_LABELS[duplicate.status]}).{' '}
            <button
              type="button"
              className={styles.duplicateLink}
              onClick={() => onOpenExisting(duplicate.id)}
            >
              Open the existing entry
            </button>
          </Notice>
        )}
      </div>
      {loadError}
      {invalid && <Notice kind="error">{invalid}</Notice>}
      {failure && (
        <Notice kind="error" rescueFocus>
          {errorMessage(failure)}
        </Notice>
      )}
    </>
  );
}
