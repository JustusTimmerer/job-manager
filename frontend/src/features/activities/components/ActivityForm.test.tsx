import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { deferred } from '../../../shared/testing/deferred';
import { moveFocusToThePage } from '../../../shared/testing/focus';
import { renderWithProviders } from '../../../shared/testing/render';
import { anApplication } from '../../applications/testing/builders';
import { anActivity } from '../testing/builders';
import { ActivityForm, type ActivityFormProps } from './ActivityForm';

describe('ActivityForm', () => {
  it('keeps the stored time of an entry whose start stays unchanged', async () => {
    const onSubmit = vi.fn<ActivityFormProps['onSubmit']>(() =>
      Promise.resolve(),
    );
    renderWithProviders(
      <ActivityForm
        kind="email"
        activity={anActivity({
          kind: 'email',
          title: 'Einladung',
          startsAt: '2026-10-07T08:15:37+00:00',
        })}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    await userEvent.type(screen.getByLabelText('Title'), ' zum Gespräch');
    await userEvent.click(screen.getByRole('button', { name: 'Save entry' }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ startsAt: '2026-10-07T08:15:37+00:00' }),
      undefined,
    );
  });

  it('asks for an application when it offers a choice', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(
      <ActivityForm
        kind="video"
        applications={[anApplication()]}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Add entry' }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Choose an application.',
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('hands over the request with blank text as null and the application apart', async () => {
    const onSubmit = vi.fn<ActivityFormProps['onSubmit']>(() =>
      Promise.resolve(),
    );
    renderWithProviders(
      <ActivityForm
        kind="note"
        applications={[anApplication({ id: 4, company: 'Fabrikam AG' })]}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Application *' }),
      '4',
    );
    await userEvent.type(screen.getByLabelText('Title'), 'Follow up');
    await userEvent.click(screen.getByRole('button', { name: 'Add entry' }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'note',
        title: 'Follow up',
        participants: null,
        location: null,
        notes: null,
      }),
      4,
    );
    expect(onSubmit.mock.calls[0]?.[0]).not.toHaveProperty('applicationId');
  });

  it('refuses an end before the start', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(
      <ActivityForm
        kind="phone"
        defaultStart={new Date(2026, 9, 8, 14, 0)}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    await userEvent.type(screen.getByLabelText('Until (optional)'), '13:00');
    await userEvent.click(screen.getByRole('button', { name: 'Add entry' }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'The end time must be after the start time.',
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('disables saving while the save is unanswered and shows a failure', async () => {
    const save = deferred();
    const onSubmit = vi.fn(() => save.promise);
    renderWithProviders(
      <ActivityForm
        kind="note"
        activity={anActivity()}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Save entry' }));
    const saving = screen.getByRole('button', { name: 'Saving…' });
    expect(saving).toBeDisabled();
    save.reject(new Error('The entry no longer exists.'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The entry no longer exists.',
    );
    expect(screen.getByRole('button', { name: 'Save entry' })).toBeEnabled();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('moves the focus from the page to the reason of a failed save', async () => {
    const save = deferred();
    renderWithProviders(
      <ActivityForm
        kind="note"
        activity={anActivity()}
        onSubmit={() => save.promise}
        onCancel={vi.fn()}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save entry' }));

    moveFocusToThePage();
    save.reject(new Error('The entry no longer exists.'));

    expect(await screen.findByRole('alert')).toHaveFocus();
  });

  it('says why an imported mail keeps its kind', () => {
    renderWithProviders(
      <ActivityForm
        kind="email"
        activity={anActivity({
          kind: 'email',
          files: [
            {
              id: 5,
              activityId: 1,
              fileName: 'Termin.eml',
              contentType: 'message/rfc822',
              size: 420,
            },
          ],
        })}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByRole('radio', { name: 'Note' })).toBeDisabled();
    expect(
      screen.getByRole('group', { name: 'Kind' }),
    ).toHaveAccessibleDescription('An imported mail stays an email.');
  });

  it('asks to close on Escape and cancels on Cancel', async () => {
    const onCancel = vi.fn();
    const onDismiss = vi.fn();
    renderWithProviders(
      <ActivityForm
        kind="note"
        onSubmit={vi.fn()}
        onCancel={onCancel}
        onDismiss={onDismiss}
      />,
    );
    const form = screen.getByRole('form', { name: 'New entry' });

    await userEvent.type(
      within(form).getByRole('textbox', { name: 'Title' }),
      '{Escape}',
    );
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    await userEvent.click(within(form).getByRole('button', { name: 'Cancel' }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('reports unsaved changes and their undo', async () => {
    const onUnsavedChange = vi.fn();
    renderWithProviders(
      <ActivityForm
        kind="note"
        activity={anActivity({ title: 'Call back' })}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
        onUnsavedChange={onUnsavedChange}
      />,
    );
    const title = screen.getByRole('textbox', { name: 'Title' });

    await userEvent.type(title, 's');
    expect(onUnsavedChange).toHaveBeenLastCalledWith(true);
    await userEvent.type(title, '{Backspace}');

    expect(onUnsavedChange).toHaveBeenLastCalledWith(false);
  });

  it('says next to its buttons why a close waits', () => {
    renderWithProviders(
      <ActivityForm
        kind="note"
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
        closeRefused
      />,
    );

    expect(
      screen.getByText('Unsaved changes. Save them or click Cancel.'),
    ).toHaveRole('status');
  });
});
