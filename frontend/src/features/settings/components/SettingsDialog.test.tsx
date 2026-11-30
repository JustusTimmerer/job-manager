import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { showDarkPage } from '../../../shared/testing/colorScheme';
import { deferred } from '../../../shared/testing/deferred';
import { moveFocusToThePage } from '../../../shared/testing/focus';
import { implicitCloses } from '../../../shared/testing/implicitCloses';
import { renderWithProviders } from '../../../shared/testing/render';
import { server } from '../../../shared/testing/server';
import { UNSAVED_NOTICE } from '../../../shared/testing/unsavedNotice';
import { anApplication } from '../../applications/testing/builders';
import { useSettings } from '../hooks/useSettings';
import { SettingsDialog } from './SettingsDialog';

function StoredSettingsDialog(
  props: Omit<ComponentProps<typeof SettingsDialog>, 'settingsQuery'>,
) {
  const settingsQuery = useSettings();
  return <SettingsDialog settingsQuery={settingsQuery} {...props} />;
}

async function renderDialog({
  systemDark = null,
  readable = true,
}: { systemDark?: boolean | null; readable?: boolean } = {}) {
  server.use(
    http.get('/api/outlook-addin', () =>
      HttpResponse.json({
        state: 'off',
        supportedOutlookInstalled: true,
        registeredCopy: 'none',
        installedBySetup: false,
      }),
    ),
    http.get('/api/settings', () =>
      readable
        ? HttpResponse.json({})
        : HttpResponse.json(
            { status: 500, detail: 'A setting is not valid JSON.' },
            { status: 500 },
          ),
    ),
  );
  const onSaved = vi.fn();
  const onClose = vi.fn();
  const onDatabaseReplaced = vi.fn();
  const rendered = renderWithProviders(
    <StoredSettingsDialog
      preferredLocations={['Hamburg']}
      theme="light"
      applications={[
        anApplication({ location: 'Hamburg' }),
        anApplication({ id: 2, location: 'Berlin' }),
      ]}
      extensionDirectory={null}
      systemDark={systemDark}
      onSaved={onSaved}
      onDatabaseReplaced={onDatabaseReplaced}
      onClose={onClose}
    />,
  );
  await (readable
    ? screen.findByRole('radio', { name: 'Dark' })
    : screen.findByRole('alert'));
  return { ...rendered, onSaved, onClose, onDatabaseReplaced };
}

function serveSaves() {
  const saved: Record<string, unknown> = {};
  server.use(
    http.put('/api/settings/:key', async ({ params, request }) => {
      saved[String(params.key)] = await request.json();
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return saved;
}

const theme = () => document.documentElement.dataset.theme;

describe('SettingsDialog', () => {
  it('previews a theme and restores the saved one on cancel', async () => {
    const { onClose } = await renderDialog();

    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(theme()).toBe('dark');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(theme()).toBe('light');
    expect(onClose).toHaveBeenCalled();
  });

  it('previews System as dark where the window reports a dark system on a light page', async () => {
    await renderDialog({ systemDark: true });

    await userEvent.click(screen.getByRole('radio', { name: 'System' }));

    expect(theme()).toBe('dark');
  });

  it('previews System as light where the window reports a light system on a dark page', async () => {
    showDarkPage(true);
    await renderDialog({ systemDark: false });

    await userEvent.click(screen.getByRole('radio', { name: 'System' }));

    expect(theme()).toBe('light');
  });

  it('previews System with the dark page where the window reports none', async () => {
    showDarkPage(true);
    await renderDialog({ systemDark: null });

    await userEvent.click(screen.getByRole('radio', { name: 'System' }));

    expect(theme()).toBe('dark');
  });

  it('counts the applications that match the preferred locations', async () => {
    await renderDialog();
    expect(
      screen.getByText('1 of 2 applications have a preferred location.'),
    ).toBeVisible();

    await userEvent.type(
      screen.getByRole('textbox', { name: 'Add a preferred location' }),
      'Berlin',
    );

    expect(
      screen.getByText('2 of 2 applications have a preferred location.'),
    ).toBeVisible();
  });

  it('saves the locations, including a typed one, and the theme', async () => {
    const saved = serveSaves();
    const { onSaved } = await renderDialog();

    await userEvent.click(
      screen.getByRole('button', { name: 'Remove Hamburg' }),
    );
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Add a preferred location' }),
      'Remote',
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(saved).toEqual({ preferredLocations: ['Remote'], theme: 'dark' });
    expect(
      screen.getByRole('status', { name: 'Announcements' }),
    ).toHaveTextContent('Settings saved.');
  });

  it('splits a typed text at commas on Save, as Add does', async () => {
    const saved = serveSaves();
    const { onSaved } = await renderDialog();

    await userEvent.type(
      screen.getByRole('textbox', { name: 'Add a preferred location' }),
      'Berlin, Kiel',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(saved.preferredLocations).toEqual(['Hamburg', 'Berlin', 'Kiel']);
  });

  it('moves the focus from the page to the reason of a failed save', async () => {
    const answer = deferred();
    server.use(
      http.put('/api/settings/:key', async () => {
        await answer.promise;
        return HttpResponse.json(
          { detail: 'The disk is full.' },
          { status: 503 },
        );
      }),
    );
    await renderDialog();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    moveFocusToThePage();
    answer.resolve(undefined);

    expect(await screen.findByRole('alert')).toHaveFocus();
  });

  it('shows why saving failed and stays open', async () => {
    server.use(
      http.put('/api/settings/:key', () =>
        HttpResponse.json(
          {
            errors: {
              value: ['A setting value can have at most 65,536 characters.'],
            },
          },
          { status: 422 },
        ),
      ),
      http.get('/api/settings', () => HttpResponse.json({})),
    );
    const { onSaved } = await renderDialog();

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A setting value can have at most 65,536 characters.',
    );
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('sends one save while the save is unanswered', async () => {
    let requests = 0;
    server.use(
      http.put('/api/settings/:key', async () => {
        requests++;
        await delay(50);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { onSaved } = await renderDialog();

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await userEvent.click(screen.getByRole('button', { name: 'Saving…' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(requests).toBe(2);
  });

  describe('unsaved changes', () => {
    const dialog = () => screen.getByRole('dialog', { name: 'Settings' });

    it.each(implicitCloses)(
      'keep a changed theme open on %s and say why',
      async (_close, close) => {
        const { onClose } = await renderDialog();
        await userEvent.click(screen.getByRole('radio', { name: 'Dark' }));

        await close(dialog());

        expect(onClose).not.toHaveBeenCalled();
        expect(screen.getByText(UNSAVED_NOTICE)).toBeVisible();
        expect(theme()).toBe('dark');
      },
    );

    it.each(implicitCloses)(
      'do not keep unchanged settings open on %s',
      async (_close, close) => {
        const { onClose } = await renderDialog();

        await close(dialog());

        expect(onClose).toHaveBeenCalled();
      },
    );

    it('keep a typed location that is not added yet', async () => {
      const { onClose } = await renderDialog();
      await userEvent.type(
        screen.getByRole('textbox', { name: 'Add a preferred location' }),
        'Berlin',
      );

      await userEvent.keyboard('{Escape}');

      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getByText(UNSAVED_NOTICE)).toBeVisible();
    });

    it('keep a removed location', async () => {
      const { onClose } = await renderDialog();
      await userEvent.click(
        screen.getByRole('button', { name: 'Remove Hamburg' }),
      );

      fireEvent.mouseDown(dialog());

      expect(onClose).not.toHaveBeenCalled();
    });

    it('do not keep the dialog open on a click on Cancel', async () => {
      const { onClose } = await renderDialog();
      await userEvent.click(screen.getByRole('radio', { name: 'Dark' }));

      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(onClose).toHaveBeenCalled();
      expect(theme()).toBe('light');
    });
  });

  it('keeps unread settings out of reach and the database in reach', async () => {
    const { onClose } = await renderDialog({ readable: false });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'The settings could not be loaded. A setting is not valid JSON.',
    );
    expect(screen.queryByRole('radio')).toBeNull();
    expect(
      screen.queryByRole('textbox', { name: 'Add a preferred location' }),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Export…' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Import…' })).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('restores a database from Settings whose settings cannot be read', async () => {
    const imported: string[] = [];
    server.use(
      http.post('/api/database-imports', async ({ request }) => {
        imported.push(await request.text());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { onDatabaseReplaced } = await renderDialog({ readable: false });

    fireEvent.change(screen.getByLabelText('Database file to import'), {
      target: { files: [new File(['clean export'], 'jobs-clean.db')] },
    });
    await userEvent.click(
      screen.getByRole('button', { name: 'Import jobs-clean.db' }),
    );

    await waitFor(() => expect(onDatabaseReplaced).toHaveBeenCalledTimes(1));
    expect(imported).toEqual(['clean export']);
  });

  it('stays open during an import and shows its later refusal', async () => {
    const answer = deferred();
    server.use(
      http.post('/api/database-imports', async () => {
        await answer.promise;
        return HttpResponse.json(
          {
            status: 422,
            detail:
              'The file is not a SQLite database. ' +
              'The current database stays as it is.',
          },
          { status: 422 },
        );
      }),
    );
    const { onClose } = await renderDialog();
    fireEvent.change(screen.getByLabelText('Database file to import'), {
      target: { files: [new File(['not sqlite'], 'notes.db')] },
    });
    await userEvent.click(
      screen.getByRole('button', { name: 'Import notes.db' }),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(
      screen.getByText(
        'Settings close once the export or import has finished.',
      ),
    ).toBeVisible();
    answer.resolve(undefined);

    const refusal =
      'Import failed. The file is not a SQLite database. ' +
      'The current database stays as it is.';
    expect(await screen.findByRole('alert')).toHaveTextContent(refusal);
    expect(
      screen.getByRole('status', { name: 'Announcements' }),
    ).toHaveTextContent(refusal);
    expect(
      screen.queryByText(
        'Settings close once the export or import has finished.',
      ),
    ).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
