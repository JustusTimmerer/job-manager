import {
  request,
  requestOptional,
  requestWithoutContent,
  send,
} from '../../shared/api/client';
import type {
  ApplicationDetailsResponse,
  ApplicationRequest,
  ApplicationResponse,
  JobCapture,
  Stage,
  StageRequest,
  Status,
  StatusRequest,
} from './types';

export const applicationsApi = {
  list: (signal?: AbortSignal) =>
    request<ApplicationResponse[]>('/api/applications', { signal }),
  get: (id: number, signal?: AbortSignal) =>
    request<ApplicationDetailsResponse>(`/api/applications/${id}`, { signal }),
  create: (input: ApplicationRequest) =>
    request<ApplicationDetailsResponse>(
      '/api/applications',
      send('POST', input),
    ),
  update: (id: number, input: ApplicationRequest) =>
    request<ApplicationDetailsResponse>(
      `/api/applications/${id}`,
      send('PUT', input),
    ),
  setStatus: (id: number, status: Status) =>
    request<ApplicationDetailsResponse>(
      `/api/applications/${id}/status`,
      send('PUT', { status } satisfies StatusRequest),
    ),
  setStage: (id: number, stage: Stage | null) =>
    request<ApplicationDetailsResponse>(
      `/api/applications/${id}/stage`,
      send('PUT', { stage } satisfies StageRequest),
    ),
  remove: (id: number) =>
    requestWithoutContent(`/api/applications/${id}`, { method: 'DELETE' }),
  takeCapture: () =>
    requestOptional<JobCapture>('/api/captures/take', { method: 'POST' }),
};
