import { daysSince } from '../../../shared/logic/dates';
import type { ApplicationResponse } from '../types';

const NO_REPLY_DAYS = 14;

export function daysWithoutReply(
  application: ApplicationResponse,
): number | null {
  if (application.status !== 'inprogress') return null;
  if (application.stage !== null && application.stage !== 'applied')
    return null;
  const waiting = daysSince(application.statusChangedAt);
  return waiting >= NO_REPLY_DAYS ? waiting : null;
}
