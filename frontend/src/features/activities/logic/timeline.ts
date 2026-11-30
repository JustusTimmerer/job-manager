import type { ActivityResponse } from '../types';

export type TimelineSection = 'upcoming' | 'history';

export interface KeptEntry {
  id: number;
  section: TimelineSection;
}

const isUpcoming = (activity: ActivityResponse, now: Date) =>
  (activity.kind === 'reminder' && !activity.done) ||
  (activity.kind !== 'email' &&
    activity.kind !== 'note' &&
    new Date(activity.startsAt) > now);

// The upcoming entries come soonest first. The history keeps the order of the
// server, newest first. The kept entry stays in its section at any time.
export function splitTimeline(
  activities: ActivityResponse[],
  now: Date,
  kept: KeptEntry | null = null,
) {
  const upcoming = activities
    .filter((a) =>
      a.id === kept?.id ? kept.section === 'upcoming' : isUpcoming(a, now),
    )
    .sort(
      (first, second) =>
        Date.parse(first.startsAt) - Date.parse(second.startsAt),
    );
  const history = activities.filter((a) => !upcoming.includes(a));
  return { upcoming, history };
}
