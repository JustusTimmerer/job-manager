import { describe, expect, it } from 'vitest';

import { LINK_FAILED, LINK_OPENED, linkMessage } from './linkEvents';

describe('linkMessage', () => {
  it('reads the message of a failed link', () => {
    expect(
      linkMessage(new CustomEvent(LINK_FAILED, { detail: 'No browser.' })),
    ).toBe('No browser.');
  });

  it('reads the message of an opened link', () => {
    expect(
      linkMessage(
        new CustomEvent(LINK_OPENED, { detail: 'Opened in your browser.' }),
      ),
    ).toBe('Opened in your browser.');
  });

  it('reads nothing from an event without a message', () => {
    expect(linkMessage(new Event(LINK_FAILED))).toBeNull();
    expect(
      linkMessage(new CustomEvent(LINK_FAILED, { detail: 404 })),
    ).toBeNull();
  });
});
