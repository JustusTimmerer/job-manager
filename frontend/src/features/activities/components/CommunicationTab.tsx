import { useEffect, useEffectEvent, useState } from 'react';

import { Notice } from '../../../shared/components/Notice';
import { useCloseGuard } from '../../../shared/hooks/useCloseGuard';
import { useFileDrop } from '../../../shared/hooks/useFileDrop';
import { useTimelineActions } from '../hooks/useTimelineActions';
import type { KeptEntry } from '../logic/timeline';
import type { ActivityKind } from '../types';
import { ActivityForm, type ActivityFormClosing } from './ActivityForm';
import { ActivityTimeline } from './ActivityTimeline';
import styles from './CommunicationTab.module.css';
import { CommunicationToolbar } from './CommunicationToolbar';

interface CommunicationTabProps {
  applicationId: number;
  focusActivityId?: number;
  onChanged: () => void;
  onUnsavedChange?: (unsaved: boolean) => void;
}

// One entry form is open at a time. Another one opens only while the open one
// has no unsaved changes.
export function CommunicationTab({
  applicationId,
  focusActivityId,
  onChanged,
  onUnsavedChange,
}: CommunicationTabProps) {
  const [newKind, setNewKind] = useState<ActivityKind | null>(null);
  const [editing, setEditing] = useState<KeptEntry | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const guard = useCloseGuard(unsaved);
  const actions = useTimelineActions(applicationId, onChanged);
  const drop = useFileDrop({
    onFiles: (files) => void actions.importFiles(files),
    stopPropagation: true,
  });

  const reportUnsaved = (next: boolean) => {
    setUnsaved(next);
    onUnsavedChange?.(next);
  };
  // The forms of a removed tab are gone with their changes.
  const reportGone = useEffectEvent(() => onUnsavedChange?.(false));
  useEffect(() => () => reportGone(), []);
  const openForm = (kind: ActivityKind | null, kept: KeptEntry | null) =>
    guard.dismiss(() => {
      setNewKind(kind);
      setEditing(kept);
    });
  const closeForm = () =>
    guard.closeNow(() => {
      setNewKind(null);
      setEditing(null);
      reportUnsaved(false);
    });
  const closing: ActivityFormClosing = {
    onCancel: closeForm,
    onDismiss: () => guard.dismiss(closeForm),
    onUnsavedChange: reportUnsaved,
    closeRefused: guard.refused,
  };

  return (
    <div
      className={styles.communication}
      onDragOver={drop.onDragOver}
      onDragLeave={drop.onDragLeave}
      onDrop={drop.onDrop}
    >
      <CommunicationToolbar
        importing={actions.importing}
        onAdd={(kind) => openForm(kind, null)}
        onImport={(files) => void actions.importFiles(files)}
      />
      <p className={styles.dropHint}>
        Drag mails from Outlook or .msg and .eml files here. In Outlook you can
        also right-click a mail and choose Job Manager: Attach.
      </p>

      {actions.error && (
        <Notice
          kind="error"
          className={styles.notice}
          onDismiss={actions.dismissError}
        >
          {actions.error}
        </Notice>
      )}

      {newKind && (
        <ActivityForm
          key={`new-${newKind}`}
          kind={newKind}
          {...closing}
          onSubmit={async (input) => {
            await actions.add(input);
            closeForm();
          }}
        />
      )}

      <ActivityTimeline
        applicationId={applicationId}
        focusActivityId={focusActivityId}
        editing={editing}
        creating={newKind !== null}
        onEdit={(activity, section) =>
          openForm(null, { id: activity.id, section })
        }
        editClosing={closing}
        onSave={async (activity, input) => {
          await actions.save(activity, input);
          closeForm();
        }}
        deletingId={actions.deletingId}
        onDelete={actions.remove}
        onToggleDone={actions.toggleDone}
        onError={actions.report}
      />

      {drop.dragging && (
        <div className={styles.dropOverlay}>
          Drop mail files to attach them to this application
        </div>
      )}
    </div>
  );
}
