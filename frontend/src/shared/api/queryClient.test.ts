import { focusManager, onlineManager, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';

import { createWrapper } from '../testing/render';
import { server } from '../testing/server';
import { request } from './client';

function countReads(status: number) {
  const counter = { reads: 0 };
  server.use(
    http.get('/api/probe', () => {
      counter.reads++;
      return HttpResponse.json({ detail: 'Broken.' }, { status });
    }),
  );
  return counter;
}

function useProbe() {
  return useQuery({
    queryKey: ['probe'],
    queryFn: ({ signal }) => request<unknown>('/api/probe', { signal }),
  });
}

describe('the query client of the app', () => {
  afterEach(() => {
    focusManager.setFocused(undefined);
    onlineManager.setOnline(true);
  });

  it('reads once after a failure, and not again on a window focus', async () => {
    const counter = countReads(500);
    const { result } = renderHook(useProbe, { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(result.current.isFetching).toBe(false));

    expect(counter.reads).toBe(1);
  });

  it('does not read again when the network comes back', async () => {
    const counter = countReads(500);
    const { result } = renderHook(useProbe, { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));

    act(() => {
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    await waitFor(() => expect(result.current.isFetching).toBe(false));

    expect(counter.reads).toBe(1);
  });
});
