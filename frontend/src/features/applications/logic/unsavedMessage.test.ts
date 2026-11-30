import { describe, expect, it } from 'vitest';

import { editorUnsavedMessage } from './unsavedMessage';

const BOTH = 'The details and an entry in Communication are not saved.';

describe('editorUnsavedMessage', () => {
  it.each([
    [false, true, false, 'Unsaved changes. Save them or click Cancel.'],
    [true, true, false, 'The details are not saved.'],
    [false, false, true, 'An entry in Communication is not saved.'],
    [true, false, true, 'An entry in Communication is not saved.'],
    [false, true, true, BOTH],
    [true, true, true, BOTH],
  ])(
    'names what is not saved (Communication tab %s, details %s, entry %s)',
    (communicationTab, detailsUnsaved, entryUnsaved, message) => {
      expect(
        editorUnsavedMessage({
          communicationTab,
          detailsUnsaved,
          entryUnsaved,
        }),
      ).toBe(message);
    },
  );
});
