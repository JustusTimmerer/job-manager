import type { HistoryEntryResponse, Stage, Status } from '../types';
import { isStage, isStatus } from './guards';

export const STATUS_LABELS: Record<Status, string> = {
  bookmarked: 'Bookmarked',
  inprogress: 'In progress',
  accepted: 'Accepted',
  notapplied: 'Not applied',
  rejected: 'Rejected',
};

export const STAGE_LABELS: Record<Stage, string> = {
  applied: 'Applied',
  interview1: '1st interview',
  interview2: '2nd interview',
  assessment: 'Assessment',
  onsite: 'On-site interview',
  offer: 'Offer',
};

// Status values from before the stage existed. They only appear in the history.
const LEGACY_STATUS_LABELS: Record<string, string> = {
  applied: 'Applied',
  interview1: '1st Interview',
  interview2: '2nd Interview',
};

export function historyLabel(entry: HistoryEntryResponse): string {
  if (entry.field === 'stage') {
    if (!entry.value) return 'Stage cleared';
    return `Stage: ${isStage(entry.value) ? STAGE_LABELS[entry.value] : entry.value}`;
  }
  if (isStatus(entry.value)) return STATUS_LABELS[entry.value];
  return LEGACY_STATUS_LABELS[entry.value] ?? entry.value;
}
