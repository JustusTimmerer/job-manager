import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { deferred } from '../../../shared/testing/deferred';
import { moveFocusToThePage } from '../../../shared/testing/focus';
import { implicitCloses } from '../../../shared/testing/implicitCloses';
import { renderWithProviders } from '../../../shared/testing/render';
import { server } from '../../../shared/testing/server';
import { UNSAVED_NOTICE } from '../../../shared/testing/unsavedNotice';
import { applicationKeys } from '../hooks/applicationKeys';
import { anApplication, detailsOf } from '../testing/builders';
import type { ApplicationResponse } from '../types';
import { ApplicationEditor, type EditorState } from './ApplicationEditor';

const stored = anApplication({
  url: 'https://jobs.example/contoso',
  notes: 'Ask about remote work',
});

function renderEditor(
  state: EditorState,
  { applications = [stored] }: { applications?: ApplicationResponse[] } = {},
) {
  const handlers = {
    onSaved: vi.fn(),
    onDeleted: vi.fn(),
    onOpenExisting: vi.fn(),
    onClose: vi.fn(),
  };
  const rendered = renderWithProviders(
    <ApplicationEditor
      state={state}
      applications={applications}
      renderCommunication={(id) => <p>Communication of {id}</p>}
      {...handlers}
    />,
  );
  return { ...rendered, ...handlers };
}

const field = (name: string) => screen.getByRole('textbox', { name });

describe('ApplicationEditor', () => {
  describe('a new application', () => {
    it('starts from the fields of a captured job ad', () => {
      renderEditor({
        mode: 'create',
        initial: { company: 'Northwind', title: 'Architect', location: null },
        fromExtension: true,
      });

      expect(field('Company *')).toHaveValue('Northwind');
      expect(field('Job title *')).toHaveValue('Architect');
      expect(field('Location')).toHaveValue('');
      expect(field('Company *')).toHaveFocus();
      expect(
        screen.getByText('Sent from the browser. Check the fields, then save.'),
      ).toBeVisible();
    });

    it('saves the draft and stores the answer in the list', async () => {
      const created = anApplication({ id: 9, company: 'Northwind' });
      let sent: unknown = null;
      server.use(
        http.post('/api/applications', async ({ request }) => {
          sent = await request.json();
          return HttpResponse.json(detailsOf(created), { status: 201 });
        }),
      );
      const { queryClient, onSaved } = renderEditor({
        mode: 'create',
        initial: {},
        fromExtension: false,
      });
      queryClient.setQueryData(applicationKeys.list(), [stored]);

      await userEvent.type(field('Company *'), 'Northwind');
      await userEvent.type(field('Job title *'), 'Architect');
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() => expect(onSaved).toHaveBeenCalled());
      expect(sent).toEqual({
        company: 'Northwind',
        title: 'Architect',
        location: null,
        url: null,
        source: null,
        employmentType: null,
        salary: null,
        description: null,
        notes: null,
        status: 'bookmarked',
        stage: null,
        appliedOn: null,
      });
      expect(queryClient.getQueryData(applicationKeys.list())).toEqual([
        stored,
        created,
      ]);
      expect(
        screen.getByRole('status', { name: 'Announcements' }),
      ).toHaveTextContent('Northwind – Senior .NET Developer saved.');
    });

    it('points to an application that has the same job ad', async () => {
      const { onOpenExisting } = renderEditor({
        mode: 'create',
        initial: { url: 'https://jobs.example/contoso/' },
        fromExtension: true,
      });

      expect(screen.getByText(/You already saved this job ad/)).toBeVisible();
      await userEvent.click(
        screen.getByRole('button', { name: 'Open the existing entry' }),
      );
      expect(onOpenExisting).toHaveBeenCalledWith(stored.id);
    });

    it('announces the same job ad in a region that was already there', async () => {
      renderEditor({ mode: 'create', initial: {}, fromExtension: false });
      const regionsBefore = screen.getAllByRole('status');

      await userEvent.type(
        screen.getByRole('textbox', { name: 'Job ad link' }),
        'https://jobs.example/contoso',
      );

      const region = screen
        .getAllByRole('status')
        .find((candidate) =>
          candidate.textContent.includes('You already saved this job ad'),
        );
      expect(region).toBeDefined();
      expect(regionsBefore).toContain(region);
    });

    it('refuses a company or a job title of spaces without a request', async () => {
      let requests = 0;
      server.use(
        http.post('/api/applications', () => {
          requests++;
          return HttpResponse.json(detailsOf(stored), { status: 201 });
        }),
      );
      renderEditor({ mode: 'create', initial: {}, fromExtension: false });

      await userEvent.type(field('Company *'), '   ');
      await userEvent.type(field('Job title *'), 'Architect');
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));

      expect(screen.getByRole('alert')).toHaveTextContent(
        'Enter a company and a job title.',
      );
      expect(requests).toBe(0);
    });

    it('keeps the draft and shows why saving failed', async () => {
      server.use(
        http.post('/api/applications', () =>
          HttpResponse.json(
            {
              title: 'One or more validation errors occurred.',
              errors: { appliedOn: ['Applied on must be a date.'] },
            },
            { status: 422 },
          ),
        ),
      );
      const { onSaved } = renderEditor({
        mode: 'create',
        initial: {},
        fromExtension: false,
      });

      await userEvent.type(field('Company *'), 'Northwind');
      await userEvent.type(field('Job title *'), 'Architect');
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Applied on must be a date.',
      );
      expect(field('Company *')).toHaveValue('Northwind');
      expect(onSaved).not.toHaveBeenCalled();
    });

    it('moves the focus from the page to the reason of a failed save', async () => {
      const answer = deferred();
      server.use(
        http.post('/api/applications', async () => {
          await answer.promise;
          return HttpResponse.json(
            { detail: 'The disk is full.' },
            { status: 503 },
          );
        }),
      );
      renderEditor({ mode: 'create', initial: {}, fromExtension: false });
      await userEvent.type(field('Company *'), 'Northwind');
      await userEvent.type(field('Job title *'), 'Architect');
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));

      moveFocusToThePage();
      answer.resolve(undefined);

      expect(await screen.findByRole('alert')).toHaveFocus();
    });

    it('sends one request while a save is unanswered', async () => {
      let requests = 0;
      const answer = deferred();
      server.use(
        http.post('/api/applications', async () => {
          requests++;
          await answer.promise;
          return HttpResponse.json(detailsOf(stored), { status: 201 });
        }),
      );
      const { onSaved } = renderEditor({
        mode: 'create',
        initial: { company: 'Northwind', title: 'Architect' },
        fromExtension: false,
      });
      const save = screen.getByRole('button', { name: 'Save' });

      await userEvent.click(save);
      await userEvent.click(screen.getByRole('button', { name: 'Saving…' }));

      expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
      answer.resolve(undefined);
      await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
      expect(requests).toBe(1);
    });
  });

  describe('an existing application', () => {
    it('shows the stored record and its history once loaded', async () => {
      server.use(
        http.get('/api/applications/1', async () => {
          await delay(30);
          return HttpResponse.json(
            detailsOf(stored, [
              {
                id: 1,
                field: 'status',
                value: 'inprogress',
                changedAt: '2026-10-01T09:00:00+00:00',
              },
            ]),
          );
        }),
      );

      renderEditor({ mode: 'edit', id: 1 });

      expect(field('Company *')).toBeDisabled();
      expect(await screen.findByDisplayValue('Contoso GmbH')).toBeEnabled();
      expect(field('Notes')).toHaveValue('Ask about remote work');
      expect(
        within(screen.getByRole('complementary')).getByText('In progress'),
      ).toBeVisible();
      expect(
        screen.getByRole('heading', {
          name: 'Contoso GmbH – Senior .NET Developer',
        }),
      ).toBeVisible();
    });

    it('says that the record is loading', async () => {
      const answer = deferred();
      server.use(
        http.get('/api/applications/1', async () => {
          await answer.promise;
          return HttpResponse.json(detailsOf(stored));
        }),
      );
      renderEditor({ mode: 'edit', id: 1 });

      expect(await screen.findByText('Loading the application…')).toBeVisible();
      answer.resolve(undefined);
      await waitFor(() =>
        expect(screen.queryByText('Loading the application…')).toBeNull(),
      );
    });

    it('shows why the record could not be loaded and loads it on retry', async () => {
      let attempts = 0;
      server.use(
        http.get('/api/applications/1', () => {
          attempts++;
          return attempts === 1
            ? HttpResponse.json(
                { title: 'Not Found', detail: 'No application has the id 1.' },
                { status: 404 },
              )
            : HttpResponse.json(detailsOf(stored));
        }),
      );
      renderEditor({ mode: 'edit', id: 1 });

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(
        'The application could not be loaded. No application has the id 1.',
      );
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
      await userEvent.click(
        within(alert).getByRole('button', { name: 'Retry' }),
      );

      expect(await screen.findByDisplayValue('Contoso GmbH')).toBeEnabled();
    });

    it('keeps the draft when a later read of the record fails', async () => {
      let reads = 0;
      server.use(
        http.get('/api/applications/1', () => {
          reads++;
          return reads === 1
            ? HttpResponse.json(detailsOf(stored))
            : HttpResponse.json(
                { detail: 'The disk is busy.' },
                { status: 503 },
              );
        }),
      );
      const { queryClient } = renderEditor({ mode: 'edit', id: 1 });
      await waitFor(() => expect(field('Notes')).toBeEnabled());
      await userEvent.type(field('Notes'), ' and the team');

      await queryClient.invalidateQueries({
        queryKey: applicationKeys.detail(1),
      });

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The application could not be loaded. The disk is busy.',
      );
      expect(field('Notes')).toHaveValue('Ask about remote work and the team');
    });

    it('sends the edited record to the server', async () => {
      let sent: unknown = null;
      server.use(
        http.get('/api/applications/1', () =>
          HttpResponse.json(detailsOf(stored)),
        ),
        http.put('/api/applications/1', async ({ request }) => {
          sent = await request.json();
          return HttpResponse.json(detailsOf({ ...stored, salary: '90k' }));
        }),
      );
      const { onSaved, queryClient } = renderEditor({ mode: 'edit', id: 1 });
      await screen.findByDisplayValue('Contoso GmbH');

      await userEvent.type(field('Salary'), '90k');
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() => expect(onSaved).toHaveBeenCalled());
      expect(sent).toMatchObject({
        company: 'Contoso GmbH',
        salary: '90k',
        notes: 'Ask about remote work',
      });
      expect(queryClient.getQueryData(applicationKeys.detail(1))).toMatchObject(
        {
          application: { salary: '90k' },
        },
      );
    });

    it('deletes only after the user confirms', async () => {
      let deletes = 0;
      server.use(
        http.get('/api/applications/1', () =>
          HttpResponse.json(detailsOf(stored)),
        ),
        http.delete('/api/applications/1', () => {
          deletes++;
          return new HttpResponse(null, { status: 204 });
        }),
      );
      const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
      const { onDeleted, queryClient } = renderEditor({ mode: 'edit', id: 1 });
      queryClient.setQueryData(applicationKeys.list(), [stored]);
      await screen.findByDisplayValue('Contoso GmbH');

      await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
      expect(deletes).toBe(0);

      confirm.mockReturnValueOnce(true);
      await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

      await waitFor(() => expect(onDeleted).toHaveBeenCalled());
      expect(deletes).toBe(1);
      expect(queryClient.getQueryData(applicationKeys.list())).toEqual([]);
    });

    it('opens on the communication tab when asked', async () => {
      server.use(
        http.get('/api/applications/1', () =>
          HttpResponse.json(detailsOf(stored)),
        ),
      );

      renderEditor({ mode: 'edit', id: 1, tab: 'communication' });

      expect(screen.getByText('Communication of 1')).toBeVisible();
      await screen.findByRole('heading', {
        name: 'Contoso GmbH – Senior .NET Developer',
      });
      const details = screen.getByRole('tab', { name: 'Details' });
      expect(
        screen.getByRole('tab', { name: 'Communication' }),
      ).toHaveAttribute('aria-selected', 'true');
      await userEvent.click(details);
      expect(await screen.findByDisplayValue('Contoso GmbH')).toBeVisible();
    });
  });

  describe('unsaved changes', () => {
    const jobAd: EditorState = {
      mode: 'create',
      initial: { company: 'Northwind', title: 'Architect' },
      fromExtension: true,
    };
    const dialog = () =>
      screen.getByRole('dialog', { name: 'New application' });

    it.each(implicitCloses)(
      'keep a changed job ad open on %s and say why',
      async (_close, close) => {
        const { onClose } = renderEditor(jobAd);
        await userEvent.type(field('Job title *'), ' (m/f/d)');

        await close(dialog());

        expect(onClose).not.toHaveBeenCalled();
        expect(screen.getByText(UNSAVED_NOTICE)).toBeVisible();
        expect(field('Job title *')).toHaveValue('Architect (m/f/d)');
      },
    );

    it.each(implicitCloses)(
      'do not keep an unchanged job ad open on %s',
      async (_close, close) => {
        const { onClose } = renderEditor(jobAd);

        await close(dialog());

        expect(onClose).toHaveBeenCalled();
      },
    );

    it.each(['Cancel', 'Close'])(
      'do not keep a changed job ad open on a click on %s',
      async (button) => {
        const { onClose } = renderEditor(jobAd);
        await userEvent.type(field('Job title *'), ' (m/f/d)');

        await userEvent.click(screen.getByRole('button', { name: button }));

        expect(onClose).toHaveBeenCalled();
      },
    );

    it('end when the changes are undone', async () => {
      const { onClose } = renderEditor(jobAd);
      await userEvent.type(field('Job title *'), 'X');
      await userEvent.keyboard('{Escape}');
      expect(onClose).not.toHaveBeenCalled();

      await userEvent.type(field('Job title *'), '{Backspace}');

      expect(screen.queryByText(UNSAVED_NOTICE)).toBeNull();
      await userEvent.type(field('Job title *'), 'Y');
      expect(screen.queryByText(UNSAVED_NOTICE)).toBeNull();
      await userEvent.type(field('Job title *'), '{Backspace}');
      await userEvent.keyboard('{Escape}');
      expect(onClose).toHaveBeenCalled();
    });

    it('keep a changed record open on a press on the backdrop', async () => {
      server.use(
        http.get('/api/applications/1', () =>
          HttpResponse.json(detailsOf(stored)),
        ),
      );
      const { onClose } = renderEditor({ mode: 'edit', id: 1 });
      const notes = await screen.findByDisplayValue('Ask about remote work');
      await waitFor(() => expect(notes).toBeEnabled());
      await userEvent.type(notes, '.');

      const pressDefault = fireEvent.mouseDown(
        screen.getByRole('dialog', { name: 'Edit application' }),
      );

      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getByText(UNSAVED_NOTICE)).toBeVisible();
      expect(pressDefault).toBe(false);
    });
  });
});
