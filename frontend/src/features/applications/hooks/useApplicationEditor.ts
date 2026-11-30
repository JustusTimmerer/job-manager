import { useState } from 'react';

import { useCloseGuard } from '../../../shared/hooks/useCloseGuard';
import type { ApplicationDraft } from '../logic/applicationForm';
import { editorUnsavedMessage } from '../logic/unsavedMessage';
import { useApplicationForm } from './useApplicationForm';

interface ApplicationEditorOptions {
  editId: number | null;
  initial: ApplicationDraft;
  communicationTab: boolean;
  entryUnsaved: boolean;
  onSaved: (keepOpen: boolean) => void;
  onDeleted: () => void;
}

// The form and the close guard of the editor. An unsaved entry in
// Communication keeps the editor open after a save, and the notice says why.
export function useApplicationEditor({
  editId,
  initial,
  communicationTab,
  entryUnsaved,
  onSaved,
  onDeleted,
}: ApplicationEditorOptions) {
  const [keptOpen, setKeptOpen] = useState(false);
  if (keptOpen && !entryUnsaved) setKeptOpen(false);
  const editor = useApplicationForm(
    editId,
    initial,
    () => {
      setKeptOpen(entryUnsaved);
      onSaved(entryUnsaved);
    },
    onDeleted,
  );
  const guard = useCloseGuard(editor.unsaved || entryUnsaved);
  return {
    editor,
    unsavedMessage:
      guard.refused || (keptOpen && entryUnsaved)
        ? editorUnsavedMessage({
            communicationTab,
            detailsUnsaved: editor.unsaved,
            entryUnsaved,
          })
        : null,
    dismiss: guard.dismiss,
  };
}
