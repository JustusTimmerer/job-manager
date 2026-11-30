import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { deferred } from '../../../shared/testing/deferred';
import { createWrapper } from '../../../shared/testing/render';
import { server } from '../../../shared/testing/server';
import { anActivity } from '../testing/builders';
import { useTimelineActions } from './useTimelineActions';

const changedMeanwhile = () =>
  HttpResponse.json(
    { title: 'Conflict', detail: 'The entry changed meanwhile.' },
    { status: 409 },
  );

describe('useTimelineActions', () => {
  it('reports a failed done change although a later one followed', async () => {
    const firstAnswer = deferred();
    const call = anActivity({ id: 7, title: 'First call' });
    const interview = anActivity({ id: 8, title: 'Interview' });
    server.use(
      http.put('/api/activities/7/done', async () => {
        await firstAnswer.promise;
        return changedMeanwhile();
      }),
      http.put('/api/activities/8/done', () =>
        HttpResponse.json({ ...interview, done: true }),
      ),
    );
    const onChanged = vi.fn();
    const { result } = renderHook(() => useTimelineActions(1, onChanged), {
      wrapper: createWrapper(),
    });

    act(() => result.current.toggleDone(call, true));
    act(() => result.current.toggleDone(interview, true));
    firstAnswer.resolve(undefined);

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(result.current.error).toBe('The entry changed meanwhile.');
  });
});
