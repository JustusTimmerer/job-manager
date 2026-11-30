import { describe, expect, it } from 'vitest';

import { anActivity } from '../testing/builders';
import { directionLabel } from './directionLabel';

describe('directionLabel', () => {
  it.each([
    ['email', 'outgoing', 'Sent'],
    ['email', 'incoming', 'Received'],
    ['phone', 'outgoing', 'Outgoing call'],
    ['phone', null, 'Incoming call'],
    ['video', 'outgoing', null],
  ] as const)(
    'labels a %s with direction %s as %s',
    (kind, direction, label) => {
      expect(directionLabel(anActivity({ kind, direction }))).toBe(label);
    },
  );
});
