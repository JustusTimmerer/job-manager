import type { ActivityKind } from '../types';

export const KIND_LABELS: Record<ActivityKind, string> = {
  email: 'Email',
  phone: 'Phone call',
  video: 'Video interview',
  onsite: 'On-site interview',
  note: 'Note',
  reminder: 'Reminder',
};
