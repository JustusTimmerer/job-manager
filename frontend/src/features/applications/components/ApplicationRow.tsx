import type { ReactNode } from 'react';

import { formatDate, relativeDays } from '../../../shared/logic/dates';
import { isWebUrl } from '../../../shared/logic/urls';
import { useRowChoice } from '../hooks/useRowChoice';
import { daysWithoutReply } from '../logic/noReply';
import type { ApplicationResponse, Stage, Status } from '../types';
import styles from './ApplicationRow.module.css';
import { LocationCell } from './LocationCell';
import { StageSelect } from './StageSelect';
import { StatusSelect } from './StatusSelect';

interface ApplicationRowProps {
  application: ApplicationResponse;
  preferredLocations: string[];
  dueMarker: ReactNode;
  failureMessageId: string | undefined;
  onOpen: () => void;
  onStatusChange: (status: Status) => void;
  onStageChange: (stage: Stage | null) => void;
}

export function ApplicationRow({
  application,
  preferredLocations,
  dueMarker,
  failureMessageId,
  onOpen,
  onStatusChange,
  onStageChange,
}: ApplicationRowProps) {
  const waitingDays = daysWithoutReply(application);
  const status = useRowChoice(application.status, onStatusChange);
  const stage = useRowChoice(application.stage, onStageChange);
  return (
    <tr className={styles.row} onClick={onOpen}>
      <td className={styles.company}>
        {dueMarker}
        <button
          type="button"
          className={styles.open}
          onClick={(event) => {
            event.stopPropagation();
            onOpen();
          }}
        >
          {application.company}
        </button>
      </td>
      <td className={styles.title}>{application.title}</td>
      <td>
        <LocationCell
          value={application.location}
          preferred={preferredLocations}
          company={application.company}
        />
      </td>
      <td>
        <StageSelect
          value={stage.value}
          status={status.value}
          compact
          label={`Stage of ${application.company}`}
          describedBy={failureMessageId}
          onChange={stage.change}
          onKeyDown={stage.keyDown}
          onPointerDown={stage.pointerDown}
          onBlur={stage.blur}
        />
      </td>
      <td>
        <StatusSelect
          value={status.value}
          variant="cell"
          label={`Status of ${application.company}`}
          describedBy={failureMessageId}
          onChange={status.change}
          onKeyDown={status.keyDown}
          onPointerDown={status.pointerDown}
          onBlur={status.blur}
        />
      </td>
      <td className={styles.clip}>
        {application.appliedOn ? (
          formatDate(application.appliedOn)
        ) : (
          <span className={styles.muted}>–</span>
        )}
      </td>
      <td className={styles.clip}>
        {relativeDays(application.statusChangedAt)}
        {waitingDays !== null && (
          <div className={styles.noReply}>No reply for {waitingDays} days</div>
        )}
      </td>
      <td className={styles.muted}>{application.source}</td>
      <td className={styles.linkCell}>
        {isWebUrl(application.url) && (
          <a
            href={application.url}
            target="_blank"
            rel="noreferrer"
            title="Open job ad"
            aria-label={`Open job ad of ${application.company}`}
            onClick={(e) => e.stopPropagation()}
          >
            ↗
          </a>
        )}
      </td>
    </tr>
  );
}
