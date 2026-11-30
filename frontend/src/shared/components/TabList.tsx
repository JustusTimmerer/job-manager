import type { KeyboardEvent } from 'react';

import { classNames } from '../styles/classNames';
import styles from './TabList.module.css';

interface TabListProps<Value extends string> {
  label: string;
  tabs: readonly { value: Value; label: string }[];
  selected: Value;
  idPrefix: string;
  panelId: string;
  onSelect: (value: Value) => void;
  className?: string;
}

export function tabId(idPrefix: string, value: string) {
  return `${idPrefix}-tab-${value}`;
}

const STEPS: Record<string, (index: number, count: number) => number> = {
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (_index, count) => count - 1,
};

// The selected tab is the one tab stop; the arrow keys, Home and End select
// another tab and move the focus with it.
export function TabList<Value extends string>({
  label,
  tabs,
  selected,
  idPrefix,
  panelId,
  onSelect,
  className,
}: TabListProps<Value>) {
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = STEPS[event.key];
    const next = step && tabs[step(index, tabs.length)];
    if (!next) return;
    event.preventDefault();
    onSelect(next.value);
    document.getElementById(tabId(idPrefix, next.value))?.focus();
  };

  return (
    <div
      className={classNames(styles.tabs, className)}
      role="tablist"
      aria-label={label}
    >
      {tabs.map((tab, index) => (
        <button
          key={tab.value}
          id={tabId(idPrefix, tab.value)}
          role="tab"
          aria-selected={selected === tab.value}
          aria-controls={panelId}
          tabIndex={selected === tab.value ? 0 : -1}
          className={selected === tab.value ? styles.active : undefined}
          onClick={() => onSelect(tab.value)}
          onKeyDown={(event) => move(event, index)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
