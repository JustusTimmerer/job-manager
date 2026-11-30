import { useRef } from 'react';

import { Spacer } from '../../../shared/components/Spacer';
import { KIND_LABELS } from '../logic/labels';
import { type ActivityKind } from '../types';
import styles from './CommunicationToolbar.module.css';

const QUICK_ADD: ActivityKind[] = [
  'phone',
  'video',
  'onsite',
  'email',
  'note',
  'reminder',
];

interface CommunicationToolbarProps {
  importing: boolean;
  onAdd: (kind: ActivityKind) => void;
  onImport: (files: File[]) => void;
}

export function CommunicationToolbar({
  importing,
  onAdd,
  onImport,
}: CommunicationToolbarProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  return (
    <div className={styles.toolbar}>
      {QUICK_ADD.map((kind) => (
        <button
          key={kind}
          className={styles.toolButton}
          onClick={() => onAdd(kind)}
        >
          + {KIND_LABELS[kind]}
        </button>
      ))}
      <Spacer />
      <button
        className={styles.toolButton}
        onClick={() => fileInput.current?.click()}
        disabled={importing}
      >
        {importing ? 'Importing…' : 'Import mail file…'}
      </button>
      <input
        ref={fileInput}
        type="file"
        accept=".msg,.eml"
        aria-label="Mail files to import"
        multiple
        hidden
        onChange={(e) => {
          onImport([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
    </div>
  );
}
