import { request, requestWithoutContent, send } from '../../shared/api/client';
import type {
  ActivityHtmlResponse,
  ActivityResponse,
  AgendaItemResponse,
  CreateActivityRequest,
  DoneRequest,
  PendingMailCreatedResponse,
  UpdateActivityRequest,
} from './types';

export const activitiesApi = {
  activities: (applicationId: number, signal?: AbortSignal) =>
    request<ActivityResponse[]>(
      `/api/applications/${applicationId}/activities`,
      {
        signal,
      },
    ),
  createActivity: (applicationId: number, input: CreateActivityRequest) =>
    request<ActivityResponse>(
      `/api/applications/${applicationId}/activities`,
      send('POST', input),
    ),
  updateActivity: (id: number, input: UpdateActivityRequest) =>
    request<ActivityResponse>(`/api/activities/${id}`, send('PUT', input)),
  setActivityDone: (id: number, done: boolean) =>
    request<ActivityResponse>(
      `/api/activities/${id}/done`,
      send('PUT', { done } satisfies DoneRequest),
    ),
  deleteActivity: (id: number) =>
    requestWithoutContent(`/api/activities/${id}`, { method: 'DELETE' }),
  activityHtml: (id: number, signal?: AbortSignal) =>
    request<ActivityHtmlResponse>(`/api/activities/${id}/html`, { signal }),
  openFile: (id: number) =>
    requestWithoutContent(`/api/activity-files/${id}/open`, {
      method: 'POST',
    }),
  fileUrl: (id: number) => `/api/activity-files/${id}`,

  // Without an application id, the mail waits until the user picks one.
  importMail: (file: File, applicationId?: number) =>
    request<ActivityResponse | PendingMailCreatedResponse>(
      `/api/mail-imports${applicationId ? `?applicationId=${applicationId}` : ''}`,
      {
        method: 'POST',
        body: file,
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name),
        },
      },
    ),

  agenda: (from: Date, signal?: AbortSignal) =>
    request<AgendaItemResponse[]>(
      `/api/agenda?from=${encodeURIComponent(from.toISOString())}`,
      { signal },
    ),
};
