import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '../../../shared/testing/render';
import { applicationToDraft } from '../logic/applicationForm';
import { anApplication } from '../testing/builders';
import { ApplicationDialog } from './ApplicationDialog';

const contoso = anApplication({ id: 1, company: 'Contoso GmbH' });

function renderEditor(loadError?: string) {
  renderWithProviders(
    <ApplicationDialog
      editId={1}
      initial={applicationToDraft(contoso)}
      loadError={loadError}
      applications={[contoso]}
      onSaved={() => undefined}
      onDeleted={() => undefined}
      onOpenExisting={() => undefined}
      onClose={() => undefined}
    />,
  );
}

describe('ApplicationDialog', () => {
  it('keeps the form unavailable while its record failed to load', () => {
    renderEditor('The application could not be read.');

    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: /Company/ })).toBeDisabled();
  });

  it('offers the form once its record is there', () => {
    renderEditor();

    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    expect(screen.getByRole('textbox', { name: /Company/ })).toBeEnabled();
  });
});
