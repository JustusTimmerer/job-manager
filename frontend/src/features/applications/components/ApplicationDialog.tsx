import type { ReactNode } from 'react';

import { Dialog } from '../../../shared/components/Dialog';
import { tabId, TabList } from '../../../shared/components/TabList';
import { classNames } from '../../../shared/styles/classNames';
import { useApplicationEditor } from '../hooks/useApplicationEditor';
import type { ApplicationDraft } from '../logic/applicationForm';
import { findDuplicate } from '../logic/duplicates';
import type { ApplicationResponse, HistoryEntryResponse } from '../types';
import styles from './ApplicationDialog.module.css';
import { ApplicationFields } from './ApplicationFields';
import { EditorFooter } from './EditorFooter';
import { EditorNotices } from './EditorNotices';
import { HistorySidebar } from './HistorySidebar';

export type EditorTab = 'details' | 'communication';

const SECTION_PANEL = 'section-panel';

const EDITOR_TABS = [
  { value: 'details', label: 'Details' },
  { value: 'communication', label: 'Communication' },
] as const;

interface ApplicationDialogProps {
  editId: number | null;
  initial: ApplicationDraft;
  fromExtension?: boolean;
  history?: HistoryEntryResponse[];
  createdAt?: string | null;
  loading?: boolean;
  loadError?: ReactNode;
  tab?: EditorTab;
  onTabChange?: (tab: EditorTab) => void;
  communication?: ReactNode;
  entryUnsaved?: boolean;
  applications: ApplicationResponse[];
  onSaved: (keepOpen: boolean) => void;
  onDeleted: () => void;
  onOpenExisting: (id: number) => void;
  onClose: () => void;
}

export function ApplicationDialog({
  editId,
  initial,
  fromExtension = false,
  history = [],
  createdAt = null,
  loading = false,
  loadError,
  tab = 'details',
  onTabChange,
  communication,
  entryUnsaved = false,
  applications,
  onSaved,
  onDeleted,
  onOpenExisting,
  onClose,
}: ApplicationDialogProps) {
  const { editor, unsavedMessage, dismiss } = useApplicationEditor({
    editId,
    initial,
    communicationTab: tab === 'communication',
    entryUnsaved,
    onSaved,
    onDeleted,
  });
  const { form } = editor;
  const isEdit = editId !== null;
  const busy = loading || editor.busy || Boolean(loadError);
  const showsCommunication = tab === 'communication' && Boolean(communication);

  const heading = isEdit ? 'Edit application' : 'New application';
  return (
    <Dialog
      label={heading}
      heading={
        isEdit && form.company ? `${form.company} – ${form.title}` : heading
      }
      description={
        fromExtension
          ? `Sent from ${form.source || 'the browser'}. Check the fields, then save.`
          : null
      }
      headerContent={
        isEdit &&
        onTabChange && (
          <TabList
            label="Sections"
            tabs={EDITOR_TABS}
            selected={tab}
            idPrefix="section"
            panelId={SECTION_PANEL}
            onSelect={onTabChange}
            className={styles.tabs}
          />
        )
      }
      notices={
        <EditorNotices
          loading={loading}
          duplicate={isEdit ? undefined : findDuplicate(applications, form.url)}
          loadError={loadError}
          invalid={editor.invalid}
          failure={editor.failure}
          onOpenExisting={onOpenExisting}
        />
      }
      footer={
        <EditorFooter
          communication={tab === 'communication'}
          canDelete={isEdit}
          busy={busy}
          saving={editor.saving}
          unsavedMessage={unsavedMessage}
          onDelete={editor.confirmDelete}
          onClose={onClose}
        />
      }
      panel={
        isEdit && onTabChange
          ? { id: SECTION_PANEL, labelledBy: tabId('section', tab) }
          : undefined
      }
      onClose={onClose}
      onDismiss={() => dismiss(onClose)}
    >
      {communication && <div hidden={!showsCommunication}>{communication}</div>}
      {!showsCommunication && (
        <form
          id="details-form"
          className={classNames(styles.details, isEdit && styles.withSidebar)}
          onSubmit={editor.submit}
        >
          <ApplicationFields
            form={form}
            disabled={busy}
            focusFirst={!isEdit}
            onChange={editor.setField}
          />
          {isEdit && <HistorySidebar history={history} createdAt={createdAt} />}
        </form>
      )}
    </Dialog>
  );
}
