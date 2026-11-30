import type { ActivityResponse } from '../types';

export function directionLabel(activity: ActivityResponse): string | null {
  if (activity.kind === 'email')
    return activity.direction === 'outgoing' ? 'Sent' : 'Received';
  if (activity.kind === 'phone')
    return activity.direction === 'outgoing'
      ? 'Outgoing call'
      : 'Incoming call';
  return null;
}
