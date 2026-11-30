import { Fragment, type ReactNode } from 'react';

import { Notice } from '../../../shared/components/Notice';
import { COLUMNS } from '../logic/columns';
import type { ApplicationResponse, Stage, Status } from '../types';
import { ApplicationRow } from './ApplicationRow';
import styles from './ApplicationTableBody.module.css';

interface ApplicationTableBodyProps {
  rows: ApplicationResponse[];
  emptyContent: ReactNode;
  rowErrors: Record<number, string>;
  onDismissRowError: (id: number) => void;
  renderDueMarker: (applicationId: number) => ReactNode;
  preferredLocations: string[];
  onOpen: (id: number) => void;
  onStatusChange: (id: number, status: Status) => void;
  onStageChange: (id: number, stage: Stage | null) => void;
}

export function ApplicationTableBody({
  rows,
  emptyContent,
  rowErrors,
  onDismissRowError,
  renderDueMarker,
  preferredLocations,
  onOpen,
  onStatusChange,
  onStageChange,
}: ApplicationTableBodyProps) {
  return (
    <tbody>
      {rows.length === 0 && (
        <tr className={styles.emptyRow}>
          <td colSpan={COLUMNS.length + 1}>{emptyContent}</td>
        </tr>
      )}
      {rows.map((application) => {
        const error = rowErrors[application.id];
        const failureMessageId = `row-error-${application.id}`;
        return (
          <Fragment key={application.id}>
            <ApplicationRow
              application={application}
              preferredLocations={preferredLocations}
              dueMarker={renderDueMarker(application.id)}
              failureMessageId={
                error === undefined ? undefined : failureMessageId
              }
              onOpen={() => onOpen(application.id)}
              onStatusChange={(status) =>
                onStatusChange(application.id, status)
              }
              onStageChange={(stage) => onStageChange(application.id, stage)}
            />
            {error !== undefined && (
              <tr className={styles.errorRow}>
                <td colSpan={COLUMNS.length + 1}>
                  <Notice
                    kind="error"
                    id={failureMessageId}
                    onDismiss={() => onDismissRowError(application.id)}
                  >
                    {error}
                  </Notice>
                </td>
              </tr>
            )}
          </Fragment>
        );
      })}
    </tbody>
  );
}
