import type { ActivityResponse, Direction } from '../activities/types';
import type { Stage, Status } from '../applications/types';

export interface MailSuggestionResponse {
  applicationId: number;
  score: number;
  reason: string;
}

export interface PendingMailResponse {
  id: string;
  subject: string;
  from: string | null;
  fromName: string | null;
  to: string | null;
  cc: string | null;
  date: string;
  direction: Direction;
  bodyText: string | null;
  attachmentNames: string[];
  fileName: string;
  size: number;
  suggestions: MailSuggestionResponse[];
  attachedTo: number[];
}

export interface AttachMailRequest {
  applicationId?: number;
  newCompany?: string;
  newTitle?: string;
  status?: Status;
  stage?: Stage;
  direction?: Direction;
}

export interface AttachedMailResponse {
  applicationId: number;
  activity: ActivityResponse;
}

export interface PendingMailSummaryResponse {
  id: string;
  subject: string;
  from: string | null;
  fromName: string | null;
  date: string;
}
