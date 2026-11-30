import type {
  ApplicationRequest,
  ApplicationResponse,
  JobCapture,
  Stage,
  Status,
} from '../types';

// What the form edits. A field without a value holds an empty string.
export interface ApplicationDraft {
  company: string;
  title: string;
  location: string;
  url: string;
  source: string;
  employmentType: string;
  salary: string;
  description: string;
  notes: string;
  status: Status;
  stage: Stage | '';
  appliedOn: string;
}

export const EMPTY_APPLICATION_DRAFT: ApplicationDraft = {
  company: '',
  title: '',
  location: '',
  url: '',
  source: '',
  employmentType: '',
  salary: '',
  description: '',
  notes: '',
  status: 'bookmarked',
  stage: '',
  appliedOn: '',
};

export function applicationToDraft(
  application: ApplicationResponse,
): ApplicationDraft {
  return {
    company: application.company,
    title: application.title,
    location: application.location ?? '',
    url: application.url ?? '',
    source: application.source ?? '',
    employmentType: application.employmentType ?? '',
    salary: application.salary ?? '',
    description: application.description ?? '',
    notes: application.notes ?? '',
    status: application.status,
    stage: application.stage ?? '',
    appliedOn: application.appliedOn ?? '',
  };
}

export function captureToDraft(capture: JobCapture): ApplicationDraft {
  const values = Object.fromEntries(
    Object.entries(capture).map(([key, value]) => [key, value ?? '']),
  );
  return { ...EMPTY_APPLICATION_DRAFT, ...values };
}

const isDraftField = (key: string): key is keyof ApplicationDraft =>
  key in EMPTY_APPLICATION_DRAFT;

export const changedFields = (
  draft: ApplicationDraft,
  read: ApplicationDraft,
) =>
  Object.keys(draft)
    .filter(isDraftField)
    .filter((key) => draft[key] !== read[key]);

// The save is built on the latest stored record, so a change made elsewhere
// while the draft was open survives. Only the fields the draft changed since
// it was read replace the stored ones.
export function rebaseDraft(
  draft: ApplicationDraft,
  read: ApplicationDraft,
  latest: ApplicationDraft,
): ApplicationDraft {
  const changed = changedFields(draft, read);
  return {
    ...latest,
    ...Object.fromEntries(changed.map((key) => [key, draft[key]])),
  };
}

const valueOrNull = (text: string) => (text.trim() === '' ? null : text);

export function draftToRequest(draft: ApplicationDraft): ApplicationRequest {
  return {
    company: draft.company,
    title: draft.title,
    location: valueOrNull(draft.location),
    url: valueOrNull(draft.url),
    source: valueOrNull(draft.source),
    employmentType: valueOrNull(draft.employmentType),
    salary: valueOrNull(draft.salary),
    description: valueOrNull(draft.description),
    notes: valueOrNull(draft.notes),
    status: draft.status,
    stage: draft.stage === '' ? null : draft.stage,
    appliedOn: valueOrNull(draft.appliedOn),
  };
}
