import { request } from '../shared/api/client';
import type { InfoResponse } from './types';

export const appApi = {
  info: (signal?: AbortSignal) =>
    request<InfoResponse>('/api/info', { signal }),
  events: () => new EventSource('/api/events'),
};
