import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '../../../shared/testing/render';
import { server } from '../../../shared/testing/server';
import { UNSAVED_NOTICE } from '../../../shared/testing/unsavedNotice';
import { anApplication, detailsOf } from '../testing/builders';
import { EditApplication } from './EditApplication';

function EntryDraft({
  onUnsavedChange = () => undefined,
}: {
  onUnsavedChange?: (unsaved: boolean) => void;
}) {
  const [notes, setNotes] = useState('');
  return (
    <textarea
      aria-label="Notes of the new entry"
      value={notes}
      onChange={(event) => {
        setNotes(event.target.value);
        onUnsavedChange(event.target.value !== '');
      }}
    />
  );
}

describe('EditApplication', () => {
  it('drops the notice of a save once the entry has no changes', async () => {
    server.use(
      http.get('/api/applications/1', () =>
        HttpResponse.json(detailsOf(anApplication())),
      ),
      http.put('/api/applications/1', () =>
        HttpResponse.json(detailsOf(anApplication())),
      ),
    );
    const onSaved = vi.fn();
    renderWithProviders(
      <EditApplication
        id={1}
        initialTab="communication"
        applications={[]}
        renderCommunication={(onUnsavedChange) => (
          <EntryDraft onUnsavedChange={onUnsavedChange} />
        )}
        onSaved={onSaved}
        onDeleted={vi.fn()}
        onOpenExisting={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    await screen.findByRole('heading', { name: /^Contoso GmbH/ });
    const dialog = screen.getByRole('dialog', { name: 'Edit application' });
    const entry = within(dialog).getByRole('textbox', {
      name: 'Notes of the new entry',
    });
    await userEvent.type(entry, 'Salary range discussed');
    await userEvent.click(within(dialog).getByRole('tab', { name: 'Details' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      await within(dialog).findByText(
        'An entry in Communication is not saved.',
      ),
    ).toBeVisible();
    expect(onSaved).toHaveBeenCalledWith(true);

    await userEvent.click(
      within(dialog).getByRole('tab', { name: 'Communication' }),
    );
    await userEvent.clear(entry);

    expect(
      within(dialog).queryByText('An entry in Communication is not saved.'),
    ).toBeNull();
    await userEvent.type(entry, 'Call back on Monday');
    expect(within(dialog).queryByText(/not saved/)).toBeNull();
    await userEvent.click(within(dialog).getByRole('tab', { name: 'Details' }));
    expect(within(dialog).queryByText(/not saved|Unsaved changes/)).toBeNull();
  });

  it('keeps the dialog open while an entry has unsaved changes', async () => {
    server.use(
      http.get('/api/applications/1', () =>
        HttpResponse.json(detailsOf(anApplication())),
      ),
    );
    const onClose = vi.fn();
    renderWithProviders(
      <EditApplication
        id={1}
        initialTab="communication"
        applications={[]}
        renderCommunication={(onUnsavedChange) => (
          <EntryDraft onUnsavedChange={onUnsavedChange} />
        )}
        onSaved={vi.fn()}
        onDeleted={vi.fn()}
        onOpenExisting={vi.fn()}
        onClose={onClose}
      />,
    );
    await screen.findByRole('heading', { name: /^Contoso GmbH/ });
    const dialog = screen.getByRole('dialog', { name: 'Edit application' });
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: 'Notes of the new entry' }),
      'Salary range discussed',
    );

    fireEvent.mouseDown(dialog);

    expect(onClose).not.toHaveBeenCalled();
    expect(
      within(dialog).getByText('An entry in Communication is not saved.'),
    ).toBeVisible();
    await userEvent.click(within(dialog).getByRole('tab', { name: 'Details' }));
    fireEvent.mouseDown(dialog);
    expect(onClose).not.toHaveBeenCalled();
    expect(
      within(dialog).getByText('An entry in Communication is not saved.'),
    ).toBeVisible();
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: 'Notes' }),
      '.',
    );
    expect(
      within(dialog).getByText(
        'The details and an entry in Communication are not saved.',
      ),
    ).toBeVisible();
    await userEvent.click(
      within(dialog).getByRole('tab', { name: 'Communication' }),
    );
    expect(
      within(dialog).getByText(
        'The details and an entry in Communication are not saved.',
      ),
    ).toBeVisible();
    expect(within(dialog).queryByText(UNSAVED_NOTICE)).toBeNull();
  });

  it('says on the Communication tab that the details are not saved', async () => {
    server.use(
      http.get('/api/applications/1', () =>
        HttpResponse.json(detailsOf(anApplication())),
      ),
    );
    renderWithProviders(
      <EditApplication
        id={1}
        initialTab="details"
        applications={[]}
        renderCommunication={() => <EntryDraft />}
        onSaved={vi.fn()}
        onDeleted={vi.fn()}
        onOpenExisting={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    await screen.findByRole('heading', { name: /^Contoso GmbH/ });
    const dialog = screen.getByRole('dialog', { name: 'Edit application' });
    const notes = within(dialog).getByRole('textbox', { name: 'Notes' });
    await waitFor(() => expect(notes).toBeEnabled());
    await userEvent.type(notes, '.');
    fireEvent.mouseDown(dialog);
    expect(within(dialog).getByText(UNSAVED_NOTICE)).toBeVisible();

    await userEvent.click(
      within(dialog).getByRole('tab', { name: 'Communication' }),
    );

    expect(
      within(dialog).getByText('The details are not saved.'),
    ).toBeVisible();
  });

  it('keeps a typed entry when Details shows and Communication again', async () => {
    server.use(
      http.get('/api/applications/1', () =>
        HttpResponse.json(detailsOf(anApplication())),
      ),
    );
    renderWithProviders(
      <EditApplication
        id={1}
        initialTab="communication"
        applications={[]}
        renderCommunication={() => <EntryDraft />}
        onSaved={vi.fn()}
        onDeleted={vi.fn()}
        onOpenExisting={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    await screen.findByRole('heading', { name: /^Contoso GmbH/ });
    const dialog = screen.getByRole('dialog', { name: 'Edit application' });
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: 'Notes of the new entry' }),
      'Salary range discussed',
    );

    await userEvent.click(within(dialog).getByRole('tab', { name: 'Details' }));
    expect(
      within(dialog).queryByRole('textbox', {
        name: 'Notes of the new entry',
      }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('tab', { name: 'Communication' }),
    );

    expect(
      within(dialog).getByRole('textbox', { name: 'Notes of the new entry' }),
    ).toHaveValue('Salary range discussed');
  });

  it.each([
    [
      'details',
      'Open the Communication tab to attach mail files to this application.',
    ],
    [
      'communication',
      'Drop mail files on the list of entries to attach them here.',
    ],
  ] as const)(
    'says on the %s tab where a dropped mail file goes',
    async (initialTab, reason) => {
      server.use(
        http.get('/api/applications/1', () =>
          HttpResponse.json(detailsOf(anApplication())),
        ),
      );
      renderWithProviders(
        <EditApplication
          id={1}
          initialTab={initialTab}
          applications={[]}
          renderCommunication={() => <EntryDraft />}
          onSaved={vi.fn()}
          onDeleted={vi.fn()}
          onOpenExisting={vi.fn()}
          onClose={vi.fn()}
        />,
      );
      await screen.findByRole('heading', { name: /^Contoso GmbH/ });
      const dialog = screen.getByRole('dialog', { name: 'Edit application' });
      const drag = {
        dataTransfer: {
          files: [new File(['Subject: Hi'], 'Termin.eml')],
          types: ['Files'],
          dropEffect: 'copy',
        },
      };

      fireEvent.dragOver(dialog, drag);
      fireEvent.drop(dialog, drag);

      expect(within(dialog).getByText(reason)).toBeVisible();
    },
  );
});
