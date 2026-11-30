import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { deferred } from '../../../shared/testing/deferred';
import { renderWithProviders } from '../../../shared/testing/render';
import { requestField } from '../../../shared/testing/requestField';
import { server } from '../../../shared/testing/server';
import { UNSAVED_NOTICE } from '../../../shared/testing/unsavedNotice';
import { anActivity } from '../testing/builders';
import type { ActivityResponse } from '../types';
import { CommunicationTab } from './CommunicationTab';

const isBoolean = (value: unknown): value is boolean =>
  typeof value === 'boolean';

const past = anActivity({
  id: 1,
  kind: 'note',
  title: 'Spoke to the recruiter',
  startsAt: '2026-09-01T09:00:00+00:00',
});
const reminder = anActivity({
  id: 2,
  kind: 'reminder',
  title: 'Follow up with HR',
  startsAt: '2026-09-02T09:00:00+00:00',
});

function serveTimeline(...lists: ActivityResponse[][]) {
  let reads = 0;
  server.use(
    http.get('/api/applications/1/activities', () => {
      const list = lists[Math.min(reads, lists.length - 1)] ?? [];
      reads++;
      return HttpResponse.json(list);
    }),
    http.get('/api/agenda', () => HttpResponse.json([])),
  );
  return () => reads;
}

function renderTab(focusActivityId?: number) {
  const onChanged = vi.fn();
  const onUnsavedChange = vi.fn();
  const rendered = renderWithProviders(
    <CommunicationTab
      applicationId={1}
      focusActivityId={focusActivityId}
      onChanged={onChanged}
      onUnsavedChange={onUnsavedChange}
    />,
  );
  return { ...rendered, onChanged, onUnsavedChange };
}

const card = (title: string) => screen.getByRole('article', { name: title });

async function openNoteWithTitle(title: string) {
  await userEvent.click(screen.getByRole('button', { name: '+ Note' }));
  const form = screen.getByRole('form', { name: 'New entry' });
  await userEvent.type(
    within(form).getByRole('textbox', { name: 'Title' }),
    title,
  );
  return form;
}

describe('CommunicationTab', () => {
  describe('an open form with unsaved changes', () => {
    it('reports no unsaved changes once the tab is gone', async () => {
      serveTimeline([past]);
      const { onUnsavedChange, unmount } = renderTab();
      await screen.findByText('Spoke to the recruiter');
      await openNoteWithTitle('Call back');
      expect(onUnsavedChange).toHaveBeenLastCalledWith(true);

      unmount();

      expect(onUnsavedChange).toHaveBeenLastCalledWith(false);
    });

    it('stays open on a click on another kind and says why', async () => {
      serveTimeline([past]);
      renderTab();
      await screen.findByText('Spoke to the recruiter');
      const form = await openNoteWithTitle('Call back');

      await userEvent.click(
        screen.getByRole('button', { name: '+ Phone call' }),
      );

      expect(within(form).getByText(UNSAVED_NOTICE)).toBeVisible();
      expect(within(form).getByRole('textbox', { name: 'Title' })).toHaveValue(
        'Call back',
      );
      expect(within(form).getByRole('radio', { name: 'Note' })).toBeChecked();
    });

    it('stays open on a click on Edit of another entry', async () => {
      serveTimeline([past]);
      renderTab();
      await screen.findByText('Spoke to the recruiter');
      const form = await openNoteWithTitle('Call back');

      await userEvent.click(
        within(card('Spoke to the recruiter')).getByRole('button', {
          name: 'Edit Spoke to the recruiter',
        }),
      );

      expect(within(form).getByText(UNSAVED_NOTICE)).toBeVisible();
      expect(screen.queryByRole('form', { name: 'Edit entry' })).toBeNull();
    });

    it('stays open on Escape in a field', async () => {
      serveTimeline([past]);
      renderTab();
      await screen.findByText('Spoke to the recruiter');
      const form = await openNoteWithTitle('Call back');

      await userEvent.keyboard('{Escape}');

      expect(within(form).getByText(UNSAVED_NOTICE)).toBeVisible();
      expect(screen.getByRole('form', { name: 'New entry' })).toBe(form);
    });

    it('closes on Cancel, and the next form starts without the notice', async () => {
      serveTimeline([past]);
      const { onUnsavedChange } = renderTab();
      await screen.findByText('Spoke to the recruiter');
      const form = await openNoteWithTitle('Call back');
      expect(onUnsavedChange).toHaveBeenLastCalledWith(true);
      await userEvent.keyboard('{Escape}');

      await userEvent.click(
        within(form).getByRole('button', { name: 'Cancel' }),
      );

      expect(screen.queryByRole('form', { name: 'New entry' })).toBeNull();
      expect(onUnsavedChange).toHaveBeenLastCalledWith(false);
      await openNoteWithTitle('Write to HR');
      expect(screen.queryByText(UNSAVED_NOTICE)).toBeNull();
    });
  });

  describe('an open form without changes', () => {
    it('gives way to a click on another kind', async () => {
      serveTimeline([past]);
      renderTab();
      await screen.findByText('Spoke to the recruiter');
      await userEvent.click(screen.getByRole('button', { name: '+ Note' }));

      await userEvent.click(
        screen.getByRole('button', { name: '+ Phone call' }),
      );

      const form = screen.getByRole('form', { name: 'New entry' });
      expect(
        within(form).getByRole('radio', { name: 'Phone call' }),
      ).toBeChecked();
    });

    it('gives way to a click on Edit of another entry', async () => {
      serveTimeline([past]);
      renderTab();
      await screen.findByText('Spoke to the recruiter');
      await userEvent.click(screen.getByRole('button', { name: '+ Note' }));

      await userEvent.click(
        within(card('Spoke to the recruiter')).getByRole('button', {
          name: 'Edit Spoke to the recruiter',
        }),
      );

      expect(screen.queryByRole('form', { name: 'New entry' })).toBeNull();
      expect(screen.getByRole('form', { name: 'Edit entry' })).toBeVisible();
    });

    it('closes on Escape in a field', async () => {
      serveTimeline([past]);
      renderTab();
      await screen.findByText('Spoke to the recruiter');
      await userEvent.click(screen.getByRole('button', { name: '+ Note' }));
      await userEvent.click(screen.getByRole('textbox', { name: 'Title' }));

      await userEvent.keyboard('{Escape}');

      expect(screen.queryByRole('form', { name: 'New entry' })).toBeNull();
    });
  });

  it('shows a loading state, then open entries before the history', async () => {
    server.use(
      http.get('/api/applications/1/activities', async () => {
        await delay(30);
        return HttpResponse.json([past, reminder]);
      }),
    );

    renderTab();

    expect(screen.getByText('Loading…')).toBeVisible();
    const open = await screen.findByRole('region', {
      name: 'Upcoming and open',
    });
    const history = screen.getByRole('region', { name: 'History' });
    expect(within(open).getByText('Follow up with HR')).toBeVisible();
    expect(within(history).getByText('Spoke to the recruiter')).toBeVisible();
  });

  it('says that nothing is recorded yet', async () => {
    serveTimeline([]);

    renderTab();

    expect(await screen.findByText(/^No communication yet/)).toBeVisible();
  });

  it('shows why the timeline failed and loads it on retry', async () => {
    let attempts = 0;
    server.use(
      http.get('/api/applications/1/activities', () => {
        attempts++;
        return attempts === 1
          ? HttpResponse.json({ detail: 'Locked.' }, { status: 500 })
          : HttpResponse.json([past]);
      }),
    );
    renderTab();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'The communication could not be loaded. Locked.',
    );
    await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Spoke to the recruiter')).toBeVisible();
  });

  it('adds an entry and reads the timeline again', async () => {
    const reads = serveTimeline([past], [past, reminder]);
    let sent: unknown = null;
    server.use(
      http.post('/api/applications/1/activities', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(reminder, { status: 201 });
      }),
    );
    const { onChanged } = renderTab();
    await screen.findByText('Spoke to the recruiter');

    await userEvent.click(screen.getByRole('button', { name: '+ Note' }));
    const form = screen.getByRole('form', { name: 'New entry' });
    await userEvent.type(
      within(form).getByRole('textbox', { name: 'Title' }),
      'Call back',
    );
    await userEvent.click(
      within(form).getByRole('button', { name: 'Add entry' }),
    );

    expect(await screen.findByText('Follow up with HR')).toBeVisible();
    expect(sent).toMatchObject({ kind: 'note', title: 'Call back' });
    expect(reads()).toBe(2);
    expect(onChanged).toHaveBeenCalled();
    expect(screen.queryByRole('form', { name: 'New entry' })).toBeNull();
    expect(
      screen.getByRole('status', { name: 'Announcements' }),
    ).toHaveTextContent('Call back added.');
  });

  it('saves an edited entry', async () => {
    serveTimeline([past], [{ ...past, title: 'Spoke to Anna' }]);
    let sent: unknown = null;
    server.use(
      http.put('/api/activities/1', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ ...past, title: 'Spoke to Anna' });
      }),
    );
    renderTab();
    await screen.findByText('Spoke to the recruiter');

    await userEvent.click(
      within(card('Spoke to the recruiter')).getByRole('button', {
        name: 'Edit Spoke to the recruiter',
      }),
    );
    const form = screen.getByRole('form', { name: 'Edit entry' });
    const title = within(form).getByRole('textbox', { name: 'Title' });
    await userEvent.clear(title);
    await userEvent.type(title, 'Spoke to Anna');
    await userEvent.click(
      within(form).getByRole('button', { name: 'Save entry' }),
    );

    expect(await screen.findByText('Spoke to Anna')).toBeVisible();
    expect(sent).toMatchObject({ title: 'Spoke to Anna' });
  });

  it('keeps the entries and an open form when a later read fails', async () => {
    let reads = 0;
    server.use(
      http.get('/api/applications/1/activities', () => {
        reads++;
        return reads === 1
          ? HttpResponse.json([past, reminder])
          : HttpResponse.json({ detail: 'The disk is busy.' }, { status: 503 });
      }),
    );
    const { queryClient } = renderTab();
    await screen.findByText('Spoke to the recruiter');
    await userEvent.click(
      within(card('Spoke to the recruiter')).getByRole('button', {
        name: 'Edit Spoke to the recruiter',
      }),
    );
    const form = screen.getByRole('form', { name: 'Edit entry' });
    await userEvent.type(
      within(form).getByRole('textbox', { name: 'Notes' }),
      'Call back',
    );

    await queryClient.invalidateQueries({
      queryKey: ['activities', 'application', 1],
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The communication could not be loaded. The disk is busy.',
    );
    expect(
      within(screen.getByRole('form', { name: 'Edit entry' })).getByRole(
        'textbox',
        { name: 'Notes' },
      ),
    ).toHaveValue('Call back');
    expect(screen.getByText('Follow up with HR')).toBeVisible();
  });

  it('deletes an entry only after the user confirms', async () => {
    serveTimeline([past, reminder]);
    let deletes = 0;
    server.use(
      http.delete('/api/activities/1', () => {
        deletes++;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
    renderTab();
    await screen.findByText('Spoke to the recruiter');
    const deleteButton = within(card('Spoke to the recruiter')).getByRole(
      'button',
      { name: 'Delete Spoke to the recruiter' },
    );

    await userEvent.click(deleteButton);
    expect(deletes).toBe(0);
    confirm.mockReturnValueOnce(true);
    await userEvent.click(deleteButton);

    await waitFor(() =>
      expect(screen.queryByText('Spoke to the recruiter')).toBeNull(),
    );
    expect(deletes).toBe(1);
    expect(screen.getByText('Follow up with HR')).toBeVisible();
  });

  it('keeps Delete unavailable while the entry is being deleted', async () => {
    serveTimeline([past, reminder]);
    const answer = deferred();
    let deletes = 0;
    server.use(
      http.delete('/api/activities/1', async () => {
        deletes++;
        await answer.promise;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderTab();
    await screen.findByText('Spoke to the recruiter');

    await userEvent.click(
      within(card('Spoke to the recruiter')).getByRole('button', {
        name: 'Delete Spoke to the recruiter',
      }),
    );

    const deleting = within(card('Spoke to the recruiter')).getByRole(
      'button',
      { name: 'Deleting Spoke to the recruiter' },
    );
    expect(deleting).toBeDisabled();
    await userEvent.click(deleting);
    answer.resolve(undefined);
    await waitFor(() =>
      expect(screen.queryByText('Spoke to the recruiter')).toBeNull(),
    );
    expect(deletes).toBe(1);
  });

  it('refuses a drop while an import still runs', async () => {
    serveTimeline([], [past]);
    const answer = deferred();
    let imports = 0;
    server.use(
      http.post('/api/mail-imports', async () => {
        imports++;
        await answer.promise;
        return HttpResponse.json(past, { status: 201 });
      }),
    );
    renderTab();
    const hint = await screen.findByText(/^Drag mails from Outlook/);
    const drop = (name: string) =>
      fireEvent.drop(hint, {
        dataTransfer: { files: [new File(['a'], name)], types: ['Files'] },
      });

    drop('Termin.eml');
    await waitFor(() => expect(imports).toBe(1));
    drop('Absage.eml');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Wait until the current import finishes.',
    );
    answer.resolve(undefined);
    expect(await screen.findByText('Spoke to the recruiter')).toBeVisible();
    expect(imports).toBe(1);
  });

  it('shows a reminder as done while the change is unanswered', async () => {
    serveTimeline([reminder]);
    const answer = deferred();
    server.use(
      http.put('/api/activities/2/done', async () => {
        await answer.promise;
        return HttpResponse.json({ ...reminder, done: true });
      }),
    );
    renderTab();
    const done = await screen.findByRole('checkbox', {
      name: 'Done: Follow up with HR',
    });

    await userEvent.click(done);

    expect(
      screen.getByRole('checkbox', { name: 'Done: Follow up with HR' }),
    ).toBeChecked();
    expect(
      within(screen.getByRole('region', { name: 'History' })).getByText(
        'Follow up with HR',
      ),
    ).toBeVisible();
    answer.resolve(undefined);
    expect(
      await screen.findByRole('status', { name: 'Announcements' }),
    ).toHaveTextContent('Follow up with HR: done.');
    expect(
      screen.getByRole('checkbox', { name: 'Done: Follow up with HR' }),
    ).toBeChecked();
  });

  it('sends a second done change after the first answered', async () => {
    serveTimeline([reminder]);
    const firstAnswer = deferred();
    const sent: boolean[] = [];
    server.use(
      http.put('/api/activities/2/done', async ({ request }) => {
        const done = await requestField(request, 'done', isBoolean);
        sent.push(done);
        if (sent.length === 1) await firstAnswer.promise;
        return HttpResponse.json({ ...reminder, done });
      }),
    );
    renderTab();
    const done = await screen.findByRole('checkbox', {
      name: 'Done: Follow up with HR',
    });

    await userEvent.click(done);
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Done: Follow up with HR' }),
    );

    expect(sent).toEqual([true]);
    firstAnswer.resolve(undefined);
    await waitFor(() => expect(sent).toEqual([true, false]));
    expect(
      await screen.findByRole('status', { name: 'Announcements' }),
    ).toHaveTextContent('Follow up with HR: open again.');
    expect(
      screen.getByRole('checkbox', { name: 'Done: Follow up with HR' }),
    ).not.toBeChecked();
  });

  it('shows the stored state again when marking as done fails', async () => {
    serveTimeline([reminder]);
    server.use(
      http.put('/api/activities/2/done', () =>
        HttpResponse.json({ detail: 'No such entry.' }, { status: 404 }),
      ),
    );
    renderTab();
    const done = await screen.findByRole('checkbox', {
      name: 'Done: Follow up with HR',
    });

    await userEvent.click(done);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No such entry.',
    );
    expect(
      screen.getByRole('checkbox', { name: 'Done: Follow up with HR' }),
    ).not.toBeChecked();
  });

  it('refuses files that are not mails', async () => {
    serveTimeline([]);
    renderTab();
    await screen.findByText(/^No communication yet/);

    const input = screen.getByLabelText('Mail files to import');
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'notes.txt')] },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Only mail files (.msg or .eml) can be added here.',
    );
  });

  it('imports mail files and names each one that failed', async () => {
    serveTimeline([], [past]);
    const names: string[] = [];
    const applicationIds: (string | null)[] = [];
    server.use(
      http.post('/api/mail-imports', ({ request }) => {
        const name = decodeURIComponent(
          request.headers.get('X-File-Name') ?? '',
        );
        names.push(name);
        applicationIds.push(
          new URL(request.url).searchParams.get('applicationId'),
        );
        return name === 'broken.eml'
          ? HttpResponse.json(
              { detail: 'The file is not a mail.' },
              { status: 422 },
            )
          : HttpResponse.json(past, { status: 201 });
      }),
    );
    renderTab();
    await screen.findByText(/^No communication yet/);

    const input = screen.getByLabelText('Mail files to import');
    fireEvent.change(input, {
      target: {
        files: [new File(['a'], 'Termin.eml'), new File(['b'], 'broken.eml')],
      },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'broken.eml: The file is not a mail.',
    );
    expect(names).toEqual(['Termin.eml', 'broken.eml']);
    expect(applicationIds).toEqual(['1', '1']);
    expect(await screen.findByText('Spoke to the recruiter')).toBeVisible();
    expect(
      screen.getByRole('status', { name: 'Announcements' }),
    ).toHaveTextContent('1 mail added.');
  });

  it('names a dropped file that is not a mail and imports the mail', async () => {
    serveTimeline([], [past]);
    const imported: string[] = [];
    server.use(
      http.post('/api/mail-imports', ({ request }) => {
        imported.push(
          decodeURIComponent(request.headers.get('X-File-Name') ?? ''),
        );
        return HttpResponse.json(past, { status: 201 });
      }),
    );
    renderTab();
    const hint = await screen.findByText(/^Drag mails from Outlook/);

    fireEvent.drop(hint, {
      dataTransfer: {
        files: [new File(['a'], 'Termin.eml'), new File(['b'], 'CV.pdf')],
        types: ['Files'],
      },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'CV.pdf is not a mail file and was left out.',
    );
    expect(imported).toEqual(['Termin.eml']);
    expect(await screen.findByText('Spoke to the recruiter')).toBeVisible();
  });

  describe('an open form at the start of its entry', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('keeps the typed text when the entry starts', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-10-05T09:59:00Z'));
      const call = anActivity({
        id: 3,
        kind: 'phone',
        title: 'Call with HR',
        startsAt: '2026-10-05T10:00:00+00:00',
      });
      serveTimeline([call]);
      const { rerender } = renderTab();
      await screen.findByText('Call with HR');
      await userEvent.click(
        within(card('Call with HR')).getByRole('button', {
          name: 'Edit Call with HR',
        }),
      );
      await userEvent.type(
        within(screen.getByRole('form', { name: 'Edit entry' })).getByRole(
          'textbox',
          { name: 'Notes' },
        ),
        'Ask about the team',
      );

      vi.setSystemTime(new Date('2026-10-05T10:01:00Z'));
      rerender(<CommunicationTab applicationId={1} onChanged={vi.fn()} />);

      const open = screen.getByRole('region', { name: 'Upcoming and open' });
      expect(
        within(
          within(open).getByRole('form', { name: 'Edit entry' }),
        ).getByRole('textbox', { name: 'Notes' }),
      ).toHaveValue('Ask about the team');
    });
  });

  it('marks the entry it was opened for', async () => {
    serveTimeline([past, reminder]);

    renderTab(2);

    await screen.findByText('Follow up with HR');
    expect(card('Follow up with HR')).toHaveAttribute('aria-current', 'true');
    expect(card('Spoke to the recruiter')).not.toHaveAttribute('aria-current');
  });
});
