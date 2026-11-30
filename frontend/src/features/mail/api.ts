import {
  request,
  requestOptional,
  requestWithoutContent,
  send,
} from '../../shared/api/client';
import type {
  AttachedMailResponse,
  AttachMailRequest,
  PendingMailResponse,
  PendingMailSummaryResponse,
} from './types';

export const mailApi = {
  takePendingMail: () =>
    requestOptional<PendingMailResponse>('/api/mail-captures/take', {
      method: 'POST',
    }),
  pendingMails: (signal?: AbortSignal) =>
    request<PendingMailSummaryResponse[]>('/api/mail-captures', { signal }),
  pendingMail: (id: string, signal?: AbortSignal) =>
    request<PendingMailResponse>(`/api/mail-captures/${id}`, { signal }),
  attachPendingMail: (id: string, input: AttachMailRequest) =>
    request<AttachedMailResponse>(
      `/api/mail-captures/${id}/attach`,
      send('POST', input),
    ),
  discardPendingMail: (id: string) =>
    requestWithoutContent(`/api/mail-captures/${id}`, { method: 'DELETE' }),
};
