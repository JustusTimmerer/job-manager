import type { ActivityResponse } from '../types';
import { isMailFileName } from './mailFiles';

// The stored mail file of an imported mail, and the names of the files the
// mail carried, one per line.
export function activityFiles(activity: ActivityResponse) {
  return {
    original: activity.files.find((file) => isMailFileName(file.fileName)),
    attachments: activity.emailAttachments?.split('\n').filter(Boolean) ?? [],
  };
}
