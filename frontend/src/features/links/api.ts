import { requestWithoutContent, send } from '../../shared/api/client';
import type { OpenExternalRequest } from './types';

export const linksApi = {
  openExternal: (url: string) =>
    requestWithoutContent(
      '/api/open-external',
      send('POST', { url } satisfies OpenExternalRequest),
    ),
};
