import { useId } from 'react';

import { Spacer } from '../../../shared/components/Spacer';
import { formatWhen } from '../../../shared/logic/dates';
import { isWebUrl } from '../../../shared/logic/urls';
import { classNames } from '../../../shared/styles/classNames';
import { activityFiles } from '../logic/activityFiles';
import { directionLabel } from '../logic/directionLabel';
import { KIND_LABELS } from '../logic/labels';
import { type ActivityResponse } from '../types';
import styles from './ActivityCard.module.css';
import { ActivityFiles } from './ActivityFiles';
import { KindIcon } from './KindIcon';
import { MailBody } from './MailBody';

interface ActivityCardProps {
  activity: ActivityResponse;
  highlighted: boolean;
  deleting: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onToggleDone: (done: boolean) => void;
  onError: (failure: unknown) => void;
}

export function ActivityCard({
  activity,
  highlighted,
  deleting,
  onEdit,
  onDelete,
  onToggleDone,
  onError,
}: ActivityCardProps) {
  const isMail = activity.kind === 'email';
  const { original, attachments } = activityFiles(activity);
  const direction = directionLabel(activity);
  const titleId = useId();

  return (
    <article
      aria-labelledby={titleId}
      aria-current={highlighted || undefined}
      className={classNames(
        styles.card,
        highlighted && styles.highlighted,
        activity.done && styles.done,
      )}
      data-kind={activity.kind}
      id={`activity-${activity.id}`}
    >
      <div className={styles.icon}>
        <KindIcon kind={activity.kind} />
      </div>
      <div className={styles.main}>
        <div className={styles.meta}>
          <span className={styles.kind}>{KIND_LABELS[activity.kind]}</span>
          {direction && <span className={styles.metaText}>· {direction}</span>}
          <span className={styles.metaText}>
            · {formatWhen(activity.startsAt, activity.endsAt)}
          </span>
          {activity.kind === 'reminder' && (
            <label className={styles.doneToggle}>
              <input
                type="checkbox"
                aria-label={`Done: ${activity.title}`}
                checked={activity.done}
                onChange={(e) => onToggleDone(e.target.checked)}
              />
              Done
            </label>
          )}
          <Spacer />
          <button
            className={styles.action}
            aria-label={`Edit ${activity.title}`}
            onClick={onEdit}
          >
            Edit
          </button>
          <button
            className={styles.deleteAction}
            onClick={onDelete}
            disabled={deleting}
            aria-label={`${deleting ? 'Deleting' : 'Delete'} ${activity.title}`}
          >
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
        <div id={titleId} className={styles.title}>
          {activity.title}
        </div>
        {isMail && (activity.emailFrom || activity.emailTo) ? (
          <div className={styles.people}>
            {activity.emailFrom && <div>From: {activity.emailFrom}</div>}
            {activity.emailTo && <div>To: {activity.emailTo}</div>}
            {activity.emailCc && <div>Cc: {activity.emailCc}</div>}
          </div>
        ) : (
          activity.participants && (
            <div className={styles.people}>With: {activity.participants}</div>
          )
        )}
        {activity.location && (
          <div className={styles.detail}>
            {isWebUrl(activity.location) ? (
              <a href={activity.location} target="_blank" rel="noreferrer">
                {activity.location}
              </a>
            ) : (
              activity.location
            )}
          </div>
        )}
        {activity.notes && <div className={styles.notes}>{activity.notes}</div>}

        {isMail && (activity.body || activity.hasHtml) && (
          <MailBody activity={activity} />
        )}

        {(attachments.length > 0 || original) && (
          <ActivityFiles
            original={original}
            attachments={attachments}
            onError={onError}
          />
        )}
      </div>
    </article>
  );
}
