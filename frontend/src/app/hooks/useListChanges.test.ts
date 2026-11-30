import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import {
  anApplication,
  detailsOf,
} from '../../features/applications/testing/builders';
import { deferred } from '../../shared/testing/deferred';
import { createWrapper } from '../../shared/testing/render';
import { server } from '../../shared/testing/server';
import { useListChanges } from './useListChanges';

const contoso = anApplication({ id: 1, company: 'Contoso GmbH' });
const fabrikam = anApplication({ id: 2, company: 'Fabrikam AG' });

describe('useListChanges', () => {
  it('shows a failed change at its row although a later change followed', async () => {
    const firstAnswer = deferred();
    server.use(
      http.put('/api/applications/1/status', async () => {
        await firstAnswer.promise;
        return HttpResponse.json(
          { title: 'Conflict', detail: 'The application changed meanwhile.' },
          { status: 409 },
        );
      }),
      http.put('/api/applications/2/status', () =>
        HttpResponse.json(detailsOf({ ...fabrikam, status: 'rejected' })),
      ),
    );
    const { result } = renderHook(() => useListChanges([contoso, fabrikam]), {
      wrapper: createWrapper(),
    });

    act(() => result.current.changeStatus(1, 'rejected'));
    act(() => result.current.changeStatus(2, 'rejected'));
    firstAnswer.resolve(undefined);

    await waitFor(() =>
      expect(result.current.rowErrors[1]).toBe(
        'Contoso GmbH: the status could not be changed. The application changed meanwhile.',
      ),
    );
    expect(result.current.rowErrors[2]).toBeUndefined();
  });

  it('clears the error of a row when its next change succeeds', async () => {
    let answers = 0;
    server.use(
      http.put('/api/applications/1/status', () => {
        answers++;
        return answers === 1
          ? HttpResponse.json(
              { title: 'Conflict', detail: 'Changed meanwhile.' },
              { status: 409 },
            )
          : HttpResponse.json(detailsOf({ ...contoso, status: 'rejected' }));
      }),
    );
    const { result } = renderHook(() => useListChanges([contoso]), {
      wrapper: createWrapper(),
    });

    act(() => result.current.changeStatus(1, 'rejected'));
    await waitFor(() => expect(result.current.rowErrors[1]).toBeDefined());
    act(() => result.current.changeStatus(1, 'rejected'));

    await waitFor(() => expect(answers).toBe(2));
    await waitFor(() => expect(result.current.rowErrors[1]).toBeUndefined());
  });
});
