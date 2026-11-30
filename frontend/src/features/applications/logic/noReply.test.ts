import { describe, expect, it } from 'vitest';

import { addDays } from '../../../shared/logic/dates';
import { anApplication } from '../testing/builders';
import { daysWithoutReply } from './noReply';

describe('daysWithoutReply', () => {
  const daysAgo = (days: number) => {
    const noon = new Date();
    noon.setHours(12, 0, 0, 0);
    return addDays(noon, -days).toISOString();
  };

  it('counts the days of an application waiting at the stage Applied', () => {
    expect(
      daysWithoutReply(
        anApplication({ stage: 'applied', statusChangedAt: daysAgo(14) }),
      ),
    ).toBe(14);
    expect(
      daysWithoutReply(
        anApplication({ stage: null, statusChangedAt: daysAgo(20) }),
      ),
    ).toBe(20);
  });

  it('gives no hint before 14 days, after an interview or when closed', () => {
    expect(
      daysWithoutReply(anApplication({ statusChangedAt: daysAgo(13) })),
    ).toBeNull();
    expect(
      daysWithoutReply(
        anApplication({ stage: 'interview1', statusChangedAt: daysAgo(30) }),
      ),
    ).toBeNull();
    expect(
      daysWithoutReply(
        anApplication({ status: 'rejected', statusChangedAt: daysAgo(30) }),
      ),
    ).toBeNull();
  });
});
