import {
  fromLocalInput,
  nextQuarterHour,
  toLocalInput,
  toLocalTimeInput,
} from '../../../shared/logic/dates';
import {
  type ActivityKind,
  type ActivityResponse,
  type CreateActivityRequest,
  type Direction,
} from '../types';
import { KIND_LABELS } from './labels';

export interface ActivityDraft {
  kind: ActivityKind;
  start: string;
  endTime: string;
  direction: Direction;
  title: string;
  participants: string;
  location: string;
  notes: string;
  done: boolean;
  applicationId: number | '';
}

export const isScheduled = (kind: ActivityKind) =>
  kind === 'phone' ||
  kind === 'video' ||
  kind === 'onsite' ||
  kind === 'reminder';

export const hasDirection = (kind: ActivityKind) =>
  kind === 'phone' || kind === 'email';

export const hasEnd = (kind: ActivityKind) =>
  kind === 'video' || kind === 'onsite' || kind === 'phone';

export function initialDraft(
  kind: ActivityKind,
  activity: ActivityResponse | undefined,
  defaultStart: Date | undefined,
  applicationId: number | undefined,
): ActivityDraft {
  return {
    kind: activity?.kind ?? kind,
    start: toLocalInput(
      activity?.startsAt ??
        (
          defaultStart ?? (isScheduled(kind) ? nextQuarterHour() : new Date())
        ).toISOString(),
    ),
    endTime: activity?.endsAt ? toLocalTimeInput(activity.endsAt) : '',
    direction: activity?.direction ?? 'incoming',
    title: activity?.title ?? '',
    participants: activity?.participants ?? '',
    location: activity?.location ?? '',
    notes: activity?.notes ?? '',
    done: activity?.done ?? false,
    applicationId: applicationId ?? '',
  };
}

const isDraftField = (
  draft: ActivityDraft,
  key: string,
): key is keyof ActivityDraft => key in draft;

export const draftChanged = (draft: ActivityDraft, loaded: ActivityDraft) =>
  Object.keys(draft)
    .filter((key) => isDraftField(draft, key))
    .some((key) => draft[key] !== loaded[key]);

const valueOrNull = (text: string) => (text.trim() === '' ? null : text);

// The end time lies on the day of the start. The field shows minutes only, so
// an unchanged start keeps the stored time with its seconds.
export function draftToRequest(
  draft: ActivityDraft,
  needsApplication: boolean,
  stored?: ActivityResponse,
):
  | { request: CreateActivityRequest; applicationId: number | undefined }
  | { error: string } {
  if (needsApplication && draft.applicationId === '')
    return { error: 'Choose an application.' };
  if (Number.isNaN(new Date(draft.start).getTime()))
    return { error: 'Enter a valid start date and time.' };
  let endsAt: string | null = null;
  if (hasEnd(draft.kind) && draft.endTime) {
    const end = new Date(draft.start);
    end.setHours(
      Number(draft.endTime.slice(0, 2)),
      Number(draft.endTime.slice(3, 5)),
      0,
      0,
    );
    if (end < new Date(draft.start))
      return { error: 'The end time must be after the start time.' };
    endsAt = end.toISOString();
  }
  return {
    request: {
      kind: draft.kind,
      direction: hasDirection(draft.kind) ? draft.direction : null,
      startsAt:
        stored && draft.start === toLocalInput(stored.startsAt)
          ? stored.startsAt
          : fromLocalInput(draft.start),
      endsAt,
      title: draft.title.trim() || KIND_LABELS[draft.kind],
      participants: valueOrNull(draft.participants),
      location: valueOrNull(draft.location),
      notes: valueOrNull(draft.notes),
      done: draft.done,
    },
    applicationId: draft.applicationId === '' ? undefined : draft.applicationId,
  };
}
