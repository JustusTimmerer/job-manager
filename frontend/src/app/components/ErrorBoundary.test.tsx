import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '../../shared/testing/render';
import { ErrorBoundary } from './ErrorBoundary';

function Broken(): never {
  throw new Error('The list has no columns.');
}

describe('ErrorBoundary', () => {
  it('shows the failure instead of an empty window', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    renderWithProviders(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'The list has no columns.',
    );
    expect(screen.getByRole('button', { name: 'Reload' })).toBeVisible();
  });

  it('shows the failure view also for a thrown null', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    function ThrowsNull(): never {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- The test throws null on purpose.
      throw null;
    }

    renderWithProviders(
      <ErrorBoundary>
        <ThrowsNull />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Job Manager stopped showing this view',
    );
  });

  it('shows its children while nothing fails', () => {
    renderWithProviders(
      <ErrorBoundary>
        <p>All good</p>
      </ErrorBoundary>,
    );

    expect(screen.getByText('All good')).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
