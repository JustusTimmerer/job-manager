import type { Status } from '../applications/types';

export const ACTIVITY_KINDS = [
  'email',
  'phone',
  'video',
  'onsite',
  'note',
  'reminder',
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export type Direction = 'incoming' | 'outgoing';

export interface ActivityFileResponse {
  id: number;
  activityId: number;
  fileName: string;
  contentType: string;
  size: number;
}

export interface ActivityResponse {
  id: number;
  applicationId: number;
  kind: ActivityKind;
  direction: Direction | null;
  startsAt: string;
  endsAt: string | null;
  title: string;
  participants: string | null;
  location: string | null;
  notes: string | null;
  body: string | null;
  done: boolean;
  emailFrom: string | null;
  emailTo: string | null;
  emailCc: string | null;
  emailAttachments: string | null;
  hasHtml: boolean;
  createdAt: string;
  updatedAt: string;
  files: ActivityFileResponse[];
}

export interface CreateActivityRequest {
  kind: ActivityKind;
  direction: Direction | null;
  startsAt: string;
  endsAt: string | null;
  title: string;
  participants: string | null;
  location: string | null;
  notes: string | null;
  done: boolean | null;
}

// Without an application id the entry stays with its application.
export interface UpdateActivityRequest extends CreateActivityRequest {
  applicationId?: number | null;
}

export interface DoneRequest {
  done: boolean;
}

export interface ActivityHtmlResponse {
  html: string | null;
}

export interface PendingMailCreatedResponse {
  id: string;
}

export interface AgendaItemResponse {
  id: number;
  applicationId: number;
  company: string;
  applicationTitle: string;
  applicationStatus: Status;
  kind: ActivityKind;
  title: string;
  startsAt: string;
  endsAt: string | null;
  location: string | null;
  done: boolean;
}
