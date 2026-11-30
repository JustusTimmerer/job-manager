import type { ReactNode } from 'react';

import { classNames } from '../styles/classNames';
import styles from './Field.module.css';

interface FieldProps {
  label: ReactNode;
  wide?: boolean;
  children: ReactNode;
}

export function Field({ label, wide = false, children }: FieldProps) {
  return (
    <label className={classNames(styles.field, wide && styles.wide)}>
      {label}
      {children}
    </label>
  );
}
