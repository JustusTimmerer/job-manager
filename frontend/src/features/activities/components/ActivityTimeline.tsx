import { useEffect, useId } from 'react';

import { QueryError } from '../../../shared/components/QueryError';
import { useActivities } from '../hooks/useActivities';
import { usePendingDone } from '../hooks/useActivityChanges';
import {
  type KeptEntry,
  splitTimeline,
  type TimelineSection,
} from '../logic/timeline';
import type { ActivityResponse, CreateActivityRequest } from '../types';
import { ActivityCard } from './ActivityCard';
import { ActivityForm, type ActivityFormClosing } from './ActivityForm';
import styles from './ActivityTimeline.module.css';

interface ActivityTimelineProps {
  applicationId: number;
  focusActivityId: number | undefined;
  // The entry stays in the section where its editing began, so its form is
  // not remounted when the entry starts.
  editing: KeptEntry | null;
  creating: boolean;
  deletingId: number | null;
  onEdit: (activity: ActivityResponse, section: TimelineSection) => void;
  editClosing: ActivityFormClosing;
  onSave: (
    activity: ActivityResponse,
    input: CreateActivityRequest,
  ) => Promise<void>;
  onDelete: (activity: ActivityResponse) => void;
  onToggleDone: (activity: ActivityResponse, done: boolean) => void;
  onError: (failure: unknown) => void;
}

export function ActivityTimeline({
  applicationId,
  focusActivityId,
  editing,
  creating,
  deletingId,
  onEdit,
  editClosing,
  onSave,
  onDelete,
  onToggleDone,
  onError,
}: ActivityTimelineProps) {
  const query = useActivities(applicationId);
  const upcomingHeading = useId();
  const historyHeading = useId();
  const showPendingDone = usePendingDone();
  const loaded = query.isSuccess;

  useEffect(() => {
    if (!focusActivityId || !loaded) return;
    document
      .getElementById(`activity-${focusActivityId}`)
      ?.scrollIntoView({ block: 'center' });
  }, [focusActivityId, loaded]);

  const loadError = query.isError && (
    <QueryError
      what="The communication"
      error={query.error}
      retrying={query.isFetching}
      onRetry={() => void query.refetch()}
    />
  );
  if (query.isPending) return <p className={styles.loading}>Loading…</p>;
  if (query.data === undefined) return loadError;
  if (query.data.length === 0 && !creating)
    return (
      <>
        {loadError}
        <div className={styles.empty}>
          No communication yet. Add a call, an interview, a note or a reminder,
          or drop a mail here.
        </div>
      </>
    );

  const { upcoming, history } = splitTimeline(
    query.data.map(showPendingDone),
    new Date(),
    editing,
  );
  const renderList = (items: ActivityResponse[], section: TimelineSection) =>
    items.map((activity) =>
      activity.id === editing?.id ? (
        <ActivityForm
          key={activity.id}
          kind={activity.kind}
          activity={activity}
          {...editClosing}
          onSubmit={(input) => onSave(activity, input)}
        />
      ) : (
        <ActivityCard
          key={activity.id}
          activity={activity}
          highlighted={activity.id === focusActivityId}
          deleting={activity.id === deletingId}
          onEdit={() => onEdit(activity, section)}
          onDelete={() => onDelete(activity)}
          onToggleDone={(done) => onToggleDone(activity, done)}
          onError={onError}
        />
      ),
    );

  return (
    <>
      {loadError}
      {upcoming.length > 0 && (
        <section aria-labelledby={upcomingHeading}>
          <h3 id={upcomingHeading} className={styles.heading}>
            Upcoming and open
          </h3>
          {renderList(upcoming, 'upcoming')}
        </section>
      )}
      {history.length > 0 && (
        <section aria-labelledby={historyHeading}>
          <h3 id={historyHeading} className={styles.heading}>
            History
          </h3>
          {renderList(history, 'history')}
        </section>
      )}
    </>
  );
}
