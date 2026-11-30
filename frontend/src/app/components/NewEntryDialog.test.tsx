import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { anApplication } from '../../features/applications/testing/builders';
import { implicitCloses } from '../../shared/testing/implicitCloses';
import { renderWithProviders } from '../../shared/testing/render';
import { UNSAVED_NOTICE } from '../../shared/testing/unsavedNotice';
import { NewEntryDialog } from './NewEntryDialog';

function renderDialog() {
  const onClose = vi.fn();
  renderWithProviders(
    <NewEntryDialog
      date={new Date(2026, 9, 12, 10, 0)}
      applications={[anApplication()]}
      onAdded={vi.fn()}
      onClose={onClose}
    />,
  );
  const dialog = screen.getByRole('dialog', { name: 'New calendar entry' });
  return { dialog, onClose };
}

const typeTitle = (dialog: HTMLElement) =>
  userEvent.type(
    within(dialog).getByRole('textbox', { name: 'Title' }),
    'Second interview',
  );

describe('NewEntryDialog', () => {
  describe('unsaved changes', () => {
    it.each(implicitCloses)(
      'keep a typed entry open on %s and say why',
      async (_close, close) => {
        const { dialog, onClose } = renderDialog();
        await typeTitle(dialog);

        await close(dialog);

        expect(onClose).not.toHaveBeenCalled();
        const form = within(dialog).getByRole('form', { name: 'New entry' });
        expect(within(form).getByText(UNSAVED_NOTICE)).toBeVisible();
        expect(
          within(form).getByRole('textbox', { name: 'Title' }),
        ).toHaveValue('Second interview');
      },
    );

    it('keep a typed entry open on Escape outside the form', async () => {
      const { dialog, onClose } = renderDialog();
      await typeTitle(dialog);
      within(dialog).getByRole('heading', { name: 'New entry' }).focus();

      await userEvent.keyboard('{Escape}');

      expect(onClose).not.toHaveBeenCalled();
      expect(within(dialog).getByText(UNSAVED_NOTICE)).toBeVisible();
    });

    it.each(implicitCloses)(
      'do not keep an untouched entry open on %s',
      async (_close, close) => {
        const { dialog, onClose } = renderDialog();
        await userEvent.click(
          within(dialog).getByRole('textbox', { name: 'Title' }),
        );

        await close(dialog);

        expect(onClose).toHaveBeenCalled();
      },
    );

    it('do not keep a typed entry open on a click on Cancel', async () => {
      const { dialog, onClose } = renderDialog();
      await typeTitle(dialog);

      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Cancel' }),
      );

      expect(onClose).toHaveBeenCalled();
    });
  });
});
