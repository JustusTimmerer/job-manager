import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { useAnnounce } from '../hooks/useAnnounce';
import { AnnouncerProvider } from './AnnouncerProvider';

function Saver() {
  const announce = useAnnounce();
  return <button onClick={() => announce('Saved.')}>Save</button>;
}

describe('AnnouncerProvider', () => {
  it('puts a new element into the live region for a repeated message', async () => {
    render(
      <AnnouncerProvider>
        <Saver />
      </AnnouncerProvider>,
    );
    const region = screen.getByRole('status', { name: 'Announcements' });

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const first = region.firstElementChild;
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(region).toHaveTextContent('Saved.');
    expect(region.firstElementChild).not.toBe(first);
  });
});
