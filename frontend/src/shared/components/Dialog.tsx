import { type DragEvent, type ReactNode, useEffect, useRef } from 'react';

import { useDropRefusal } from '../hooks/useDropRefusal';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { carriesFiles } from '../hooks/useFileDrop';
import { useLinkFailure } from '../hooks/useLinkFailure';
import { useTimedMessage } from '../hooks/useTimedMessage';
import { keepTabInside, returnFocus } from '../logic/focus';
import { classNames } from '../styles/classNames';
import styles from './Dialog.module.css';
import { Notice } from './Notice';

interface DialogProps {
  label: string;
  heading: ReactNode;
  description?: ReactNode;
  headerContent?: ReactNode;
  notices?: ReactNode;
  footer?: ReactNode;
  width?: 'wide' | 'medium' | 'narrow';
  // Set when tabs in the header switch what the body shows.
  panel?: { id: string; labelledBy: string };
  onClose: () => void;
  // Escape, a press on the backdrop or a cancel request. Without it, they
  // close the dialog.
  onDismiss?: () => void;
  children: ReactNode;
}

// A modal dialog in the browser's top layer: the rest of the page is inert
// while it is open, and Tab cycles inside it. The focus moves to the element
// marked `data-initial-focus`, or to the heading, and back when it goes.
export function Dialog({
  label,
  heading,
  description,
  headerContent,
  notices,
  footer,
  width = 'wide',
  panel,
  onClose,
  onDismiss = onClose,
  children,
}: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headingElement = useRef<HTMLHeadingElement>(null);
  const opener = useRef<Element | null | undefined>(undefined);
  const dropRefusal = useDropRefusal();
  const [dropHint, setDropHint] = useTimedMessage(5000);
  const failedLink = useLinkFailure(dialog);
  useEscapeKey(onDismiss);

  // A file that no part of the dialog takes is refused here, with the reason.
  const refuseFiles = (event: DragEvent) => {
    if (!dropRefusal || !carriesFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'none';
    setDropHint(dropRefusal);
  };

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    opener.current ??= document.activeElement;
    if (!element.open) element.showModal();
    const initial = element.querySelector<HTMLElement>('[data-initial-focus]');
    (initial ?? headingElement.current)?.focus();
    return () => returnFocus(opener.current ?? null);
  }, []);

  return (
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- Backdrop press dismisses, Tab cycles.
    <dialog
      ref={dialog}
      className={classNames(
        styles.dialog,
        width === 'medium' && styles.medium,
        width === 'narrow' && styles.narrow,
      )}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      onMouseDown={(event) => {
        if (event.target !== event.currentTarget) return;
        // A refused dismiss keeps the focus in the field.
        event.preventDefault();
        onDismiss();
      }}
      onKeyDown={(event) => keepTabInside(event, dialog.current)}
      onDragOver={refuseFiles}
      onDrop={refuseFiles}
    >
      <div className={styles.panel}>
        <header className={styles.header}>
          <div>
            <h2 ref={headingElement} tabIndex={-1} className={styles.heading}>
              {heading}
            </h2>
            {description && <p className={styles.description}>{description}</p>}
            {headerContent}
          </div>
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </header>
        {notices && <div className={styles.notices}>{notices}</div>}
        {failedLink.message && (
          <div className={styles.notices}>
            <Notice kind="error" onDismiss={failedLink.dismiss}>
              {failedLink.message}
            </Notice>
          </div>
        )}
        <div role="status" className={styles.dropHint}>
          {dropHint && <Notice>{dropHint}</Notice>}
        </div>
        <div
          className={styles.body}
          role={panel && 'tabpanel'}
          id={panel?.id}
          aria-labelledby={panel?.labelledBy}
        >
          {children}
        </div>
        {footer && <footer className={styles.footer}>{footer}</footer>}
      </div>
    </dialog>
  );
}
