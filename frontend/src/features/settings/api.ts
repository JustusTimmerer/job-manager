import {
  request,
  requestFile,
  requestWithoutContent,
  send,
} from '../../shared/api/client';
import { windowKeyHeaders } from '../../shared/api/windowKey';
import type { OutlookAddinRequest, OutlookAddinResponse } from './types';

export const settingsApi = {
  settings: (signal?: AbortSignal) =>
    request<Record<string, unknown>>('/api/settings', { signal }),
  saveSetting: (key: string, value: unknown) =>
    requestWithoutContent(`/api/settings/${key}`, send('PUT', value)),
  outlookAddin: (signal?: AbortSignal) =>
    request<OutlookAddinResponse>('/api/outlook-addin', { signal }),
  switchOutlookAddin: (change: OutlookAddinRequest) =>
    request<OutlookAddinResponse>('/api/outlook-addin', send('PUT', change)),
  exportDatabase: () =>
    requestFile('/api/database-exports', {
      method: 'POST',
      headers: windowKeyHeaders(),
    }),
  importDatabase: (file: File) =>
    requestWithoutContent('/api/database-imports', {
      method: 'POST',
      body: file,
      headers: {
        'Content-Type': 'application/octet-stream',
        ...windowKeyHeaders(),
      },
    }),
};
