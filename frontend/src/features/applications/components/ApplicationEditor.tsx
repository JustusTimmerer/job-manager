import type { ReactNode } from 'react';

import { captureToDraft } from '../logic/applicationForm';
import type { ApplicationResponse, JobCapture } from '../types';
import { ApplicationDialog, type EditorTab } from './ApplicationDialog';
import { EditApplication } from './EditApplication';

export type EditorState =
  | { mode: 'create'; initial: JobCapture; fromExtension: boolean }
  | { mode: 'edit'; id: number; tab?: EditorTab; activityId?: number };

interface ApplicationEditorProps {
  state: EditorState;
  applications: ApplicationResponse[];
  onSaved: (keepOpen: boolean) => void;
  onDeleted: () => void;
  onOpenExisting: (id: number) => void;
  renderCommunication: (
    applicationId: number,
    focusActivityId: number | undefined,
    onUnsavedChange: (unsaved: boolean) => void,
  ) => ReactNode;
  onClose: () => void;
}

export function ApplicationEditor({
  state,
  renderCommunication,
  ...actions
}: ApplicationEditorProps) {
  if (state.mode === 'create') {
    return (
      <ApplicationDialog
        {...actions}
        editId={null}
        initial={captureToDraft(state.initial)}
        fromExtension={state.fromExtension}
      />
    );
  }
  return (
    <EditApplication
      {...actions}
      id={state.id}
      initialTab={state.tab ?? 'details'}
      renderCommunication={(onUnsavedChange) =>
        renderCommunication(state.id, state.activityId, onUnsavedChange)
      }
    />
  );
}
