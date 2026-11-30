// Whether an application is still open. How far it got is the stage.
export const STATUSES = [
  'bookmarked',
  'inprogress',
  'accepted',
  'notapplied',
  'rejected',
] as const;

export type Status = (typeof STATUSES)[number];

// The furthest step of the hiring process. The user sets it, none by default.
export const STAGES = [
  'applied',
  'interview1',
  'interview2',
  'assessment',
  'onsite',
  'offer',
] as const;

export type Stage = (typeof STAGES)[number];

export interface ApplicationResponse {
  id: number;
  company: string;
  title: string;
  location: string | null;
  url: string | null;
  source: string | null;
  employmentType: string | null;
  salary: string | null;
  description: string | null;
  notes: string | null;
  status: Status;
  stage: Stage | null;
  appliedOn: string | null;
  statusChangedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface HistoryEntryResponse {
  id: number;
  field: 'status' | 'stage';
  value: string;
  changedAt: string;
}

export interface ApplicationDetailsResponse {
  application: ApplicationResponse;
  history: HistoryEntryResponse[];
}

// The client sends every field, because the update replaces the whole record
// and an omitted field would clear the stored value.
export interface ApplicationRequest {
  company: string;
  title: string;
  location: string | null;
  url: string | null;
  source: string | null;
  employmentType: string | null;
  salary: string | null;
  description: string | null;
  notes: string | null;
  status: Status;
  stage: Stage | null;
  appliedOn: string | null;
}

export interface StatusRequest {
  status: Status;
}

export interface StageRequest {
  stage: Stage | null;
}

export type JobCapture = Partial<
  Record<
    | 'company'
    | 'title'
    | 'location'
    | 'url'
    | 'source'
    | 'employmentType'
    | 'salary'
    | 'description',
    string | null
  >
>;
