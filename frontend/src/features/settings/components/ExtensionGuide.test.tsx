import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '../../../shared/testing/render';
import { ExtensionGuide } from './ExtensionGuide';

const folder = String.raw`C:\Users\anna\AppData\Local\Programs\JobManager\extension`;

const announcements = () =>
  screen.getByRole('status', { name: 'Announcements' });

describe('ExtensionGuide', () => {
  it('names the folder that the setup installed', () => {
    renderWithProviders(<ExtensionGuide directory={folder} />);

    expect(screen.getByText(folder)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Copy path' })).toBeVisible();
  });

  it('names the folder of the repository without an installed folder', () => {
    renderWithProviders(<ExtensionGuide directory={null} />);

    expect(
      screen.getByText(/the "extension" folder of your copy of the repository/),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Copy path' }),
    ).not.toBeInTheDocument();
  });

  it('names the folder of each system while the folder is not known', () => {
    renderWithProviders(<ExtensionGuide directory={undefined} />);

    expect(
      screen.getByText(
        /On Windows, it is in the program folder. On Linux, it is in Documents\/Job Manager./,
      ),
    ).toBeVisible();
  });

  it('names the extension as chrome://extensions shows it', () => {
    renderWithProviders(<ExtensionGuide directory={folder} />);

    expect(
      screen.getByText(/click the reload button of Send to Job Manager/),
    ).toBeVisible();
  });

  it('copies the path and says so', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ExtensionGuide directory={folder} />);

    await user.click(screen.getByRole('button', { name: 'Copy path' }));

    await expect(navigator.clipboard.readText()).resolves.toBe(folder);
    expect(screen.getByText('Copied.')).toBeVisible();
    expect(announcements()).toHaveTextContent('Path copied.');
  });

  it('reports a path that could not be copied', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ExtensionGuide directory={folder} />);
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
      new Error('Denied'),
    );

    await user.click(screen.getByRole('button', { name: 'Copy path' }));

    expect(
      await screen.findByText(
        'Copying failed. Select the path and copy it by hand.',
      ),
    ).toBeVisible();
    expect(announcements()).toHaveTextContent('Copying the path failed.');
  });
});
