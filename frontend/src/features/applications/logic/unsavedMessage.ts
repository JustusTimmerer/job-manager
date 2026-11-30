import { unsavedChanges } from '../../../shared/logic/unsaved';

interface UnsavedParts {
  communicationTab: boolean;
  detailsUnsaved: boolean;
  entryUnsaved: boolean;
}

// Save on Details saves only the details, and the Communication tab has no
// Save, so the message names what is not saved.
export function editorUnsavedMessage({
  communicationTab,
  detailsUnsaved,
  entryUnsaved,
}: UnsavedParts): string {
  if (detailsUnsaved && entryUnsaved)
    return 'The details and an entry in Communication are not saved.';
  if (entryUnsaved) return 'An entry in Communication is not saved.';
  return communicationTab
    ? 'The details are not saved.'
    : unsavedChanges('Cancel');
}
