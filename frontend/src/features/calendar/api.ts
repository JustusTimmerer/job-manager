import { request } from '../../shared/api/client';
import type { AgendaItemResponse } from '../activities/types';

export const calendarApi = {
  calendar: (from: Date, to: Date, signal?: AbortSignal) =>
    request<AgendaItemResponse[]>(
      `/api/calendar?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`,
      { signal },
    ),
};
