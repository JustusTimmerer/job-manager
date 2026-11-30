import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LINK_FAILED } from '../logic/linkEvents';
import { useLinkFailure } from './useLinkFailure';

function LinkHolder() {
  const container = useRef<HTMLDivElement>(null);
  const failure = useLinkFailure(container);
  return (
    <div ref={container}>
      <a href="https://jobs.example/contoso">Job ad</a>
      {failure.message && <p role="alert">{failure.message}</p>}
      <button type="button" onClick={failure.dismiss}>
        Dismiss
      </button>
    </div>
  );
}

function failLink(message: string) {
  act(() => {
    screen
      .getByRole('link', { name: 'Job ad' })
      .dispatchEvent(
        new CustomEvent(LINK_FAILED, { bubbles: true, detail: message }),
      );
  });
}

const page = vi.fn();

afterEach(() => {
  document.removeEventListener(LINK_FAILED, page);
});

describe('useLinkFailure', () => {
  it('shows a failed link of the container and keeps it from the page', () => {
    document.addEventListener(LINK_FAILED, page);
    render(<LinkHolder />);

    failLink('The link could not be opened.');

    expect(screen.getByRole('alert')).toHaveTextContent(
      'The link could not be opened.',
    );
    expect(page).not.toHaveBeenCalled();
  });

  it('clears the message on dismiss', async () => {
    render(<LinkHolder />);
    failLink('The link could not be opened.');

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
