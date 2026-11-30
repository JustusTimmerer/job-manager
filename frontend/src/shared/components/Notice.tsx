import { type ReactNode, useEffect, useRef } from 'react';

import { classNames } from '../styles/classNames';
import styles from './Notice.module.css';

interface NoticeProps {
  kind?: 'warning' | 'error' | 'success';
  id?: string;
  onDismiss?: () => void;
  // A save disables the control that has the focus, and the browser then
  // puts the focus on the page. The notice of its failure takes it from there.
  rescueFocus?: boolean;
  className?: string;
  children: ReactNode;
}

export function Notice({
  kind = 'warning',
  id,
  onDismiss,
  rescueFocus = false,
  className,
  children,
}: NoticeProps) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const active = document.activeElement;
    if (rescueFocus && (active === null || active === document.body))
      element.current?.focus();
  }, [rescueFocus]);

  return (
    <div
      ref={element}
      tabIndex={rescueFocus ? -1 : undefined}
      id={id}
      role={kind === 'error' ? 'alert' : undefined}
      className={classNames(
        styles.notice,
        kind === 'error' && styles.error,
        kind === 'success' && styles.success,
        className,
      )}
    >
      {children}
      {onDismiss && (
        <>
          {' '}
          <button className={styles.dismiss} onClick={onDismiss}>
            Dismiss
          </button>
        </>
      )}
    </div>
  );
}
