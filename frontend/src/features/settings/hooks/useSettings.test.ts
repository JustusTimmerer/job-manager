import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { deferred } from '../../../shared/testing/deferred';
import { createWrapper } from '../../../shared/testing/render';
import { server } from '../../../shared/testing/server';
import { useSaveSetting, useSettings } from './useSettings';

function serveSettings(firstRead: 'fails' | 'succeeds') {
  const counts = { reads: 0 };
  server.use(
    http.get('/api/settings', () => {
      counts.reads++;
      return counts.reads === 1 && firstRead === 'fails'
        ? HttpResponse.json({ title: 'Server error' }, { status: 500 })
        : HttpResponse.json({ theme: 'light' });
    }),
    http.put(
      '/api/settings/theme',
      () => new HttpResponse(null, { status: 204 }),
    ),
  );
  return counts;
}

function renderSettings() {
  return renderHook(
    () => ({ settings: useSettings(), save: useSaveSetting() }),
    { wrapper: createWrapper() },
  );
}

describe('useSaveSetting', () => {
  it('reads the settings again after a save that found none in the cache', async () => {
    const counts = serveSettings('fails');
    const { result } = renderSettings();
    await waitFor(() => expect(result.current.settings.isError).toBe(true));

    act(() => result.current.save.mutate({ key: 'theme', value: 'dark' }));

    await waitFor(() => expect(counts.reads).toBe(2));
    await waitFor(() =>
      expect(result.current.settings.data).toEqual({ theme: 'light' }),
    );
  });

  it('writes a saved value into the cached settings without a read', async () => {
    const counts = serveSettings('succeeds');
    const { result } = renderSettings();
    await waitFor(() => expect(result.current.settings.isSuccess).toBe(true));

    act(() => result.current.save.mutate({ key: 'theme', value: 'dark' }));

    await waitFor(() =>
      expect(result.current.settings.data).toEqual({ theme: 'dark' }),
    );
    expect(counts.reads).toBe(1);
  });

  it('sends a second save after the first answered, so the later one stays', async () => {
    serveSettings('succeeds');
    const firstAnswer = deferred();
    const sent: unknown[] = [];
    server.use(
      http.put('/api/settings/columnWidths', async ({ request }) => {
        sent.push(await request.json());
        if (sent.length === 1) await firstAnswer.promise;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { result } = renderSettings();
    await waitFor(() => expect(result.current.settings.isSuccess).toBe(true));

    act(() =>
      result.current.save.mutate({ key: 'columnWidths', value: { title: 1 } }),
    );
    act(() =>
      result.current.save.mutate({ key: 'columnWidths', value: { title: 2 } }),
    );
    await waitFor(() => expect(sent).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(sent).toEqual([{ title: 1 }]);
    firstAnswer.resolve(undefined);
    await waitFor(() => expect(sent).toEqual([{ title: 1 }, { title: 2 }]));
    await waitFor(() =>
      expect(result.current.settings.data).toEqual({
        theme: 'light',
        columnWidths: { title: 2 },
      }),
    );
  });
});
