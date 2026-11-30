import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '../../../shared/testing/render';
import { aPendingMail } from '../testing/builders';
import { MailPreview } from './MailPreview';

const sender = () => screen.getByText(/^From:/).textContent;

describe('MailPreview', () => {
  it('names the sender with name and address', () => {
    renderWithProviders(<MailPreview mail={aPendingMail()} />);

    expect(sender()).toBe(
      'From: Anna Schmidt <anna.schmidt@contoso-gmbh.example>',
    );
  });

  it('names a sender without an address by the name only', () => {
    renderWithProviders(<MailPreview mail={aPendingMail({ from: null })} />);

    expect(sender()).toBe('From: Anna Schmidt');
  });

  it('names a sender without a name by the address only', () => {
    renderWithProviders(
      <MailPreview mail={aPendingMail({ fromName: null })} />,
    );

    expect(sender()).toBe('From: anna.schmidt@contoso-gmbh.example');
  });

  it('names the recipients of an outgoing mail', () => {
    renderWithProviders(
      <MailPreview
        mail={aPendingMail({
          direction: 'outgoing',
          to: 'Recruiting <jobs@contoso-gmbh.example>',
        })}
      />,
    );

    expect(screen.getByText(/^To:/).textContent).toBe(
      'To: Recruiting <jobs@contoso-gmbh.example>',
    );
  });
});
