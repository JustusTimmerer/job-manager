import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '../testing/render';
import { Notice } from './Notice';

describe('Notice', () => {
  it('takes the focus from the page when it rescues the focus', () => {
    renderWithProviders(
      <Notice kind="error" rescueFocus>
        The save failed.
      </Notice>,
    );

    expect(screen.getByRole('alert')).toHaveFocus();
  });

  it('leaves the focus on a control that still has it', () => {
    const field = document.createElement('input');
    document.body.append(field);
    field.focus();

    renderWithProviders(
      <Notice kind="error" rescueFocus>
        The save failed.
      </Notice>,
    );

    expect(field).toHaveFocus();
    field.remove();
  });

  it('takes no focus without the option', () => {
    renderWithProviders(<Notice kind="error">The save failed.</Notice>);

    expect(screen.getByRole('alert')).not.toHaveFocus();
  });
});
