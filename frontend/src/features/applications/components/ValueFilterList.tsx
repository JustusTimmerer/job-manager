import { useEffect, useRef, useState } from 'react';

import { classNames } from '../../../shared/styles/classNames';
import type { Column, ColumnFilter } from '../logic/columns';
import { filterOptions } from '../logic/filterOptions';
import {
  onlyValue,
  toggleShownValues,
  toggleValue,
} from '../logic/valueFilter';
import type { ApplicationResponse } from '../types';
import styles from './ValueFilterList.module.css';

interface ValueFilterListProps {
  column: Column;
  rows: ApplicationResponse[];
  selected: string[] | undefined;
  onChange: (filter: ColumnFilter | undefined) => void;
}

export function ValueFilterList({
  column,
  rows,
  selected,
  onChange,
}: ValueFilterListProps) {
  const [search, setSearch] = useState('');
  const selectAllBox = useRef<HTMLInputElement>(null);

  const options = filterOptions(column, rows, selected);
  const needle = search.trim().toLowerCase();
  const shown = needle
    ? options.filter((o) => o.label.toLowerCase().includes(needle))
    : options;
  const isChecked = (value: string) => !selected || selected.includes(value);
  const shownChecked = shown.filter((o) => isChecked(o.value)).length;

  useEffect(() => {
    if (selectAllBox.current)
      selectAllBox.current.indeterminate =
        shownChecked > 0 && shownChecked < shown.length;
  }, [shownChecked, shown.length]);

  const values = options.map((option) => option.value);
  const toggle = (value: string) =>
    onChange(toggleValue(values, selected, value));
  const toggleShown = () =>
    onChange(
      toggleShownValues(
        values,
        selected,
        shown.map((option) => option.value),
      ),
    );
  const only = (value: string) => onChange(onlyValue(values, value));

  return (
    <div className={styles.values}>
      {options.length > 6 && (
        <input
          className={styles.search}
          type="search"
          aria-label="Search values"
          placeholder="Search values…"
          value={search}
          // eslint-disable-next-line jsx-a11y-x/no-autofocus -- opened by a click, like a dialog.
          autoFocus
          onChange={(e) => setSearch(e.target.value)}
        />
      )}
      <label className={classNames(styles.option, styles.selectAll)}>
        <input
          ref={selectAllBox}
          type="checkbox"
          checked={shown.length > 0 && shownChecked === shown.length}
          onChange={toggleShown}
        />
        <span>{needle ? 'Select all results' : 'Select all'}</span>
      </label>
      <div className={styles.options}>
        {shown.map((option) => (
          <div key={option.value} className={styles.option}>
            <label className={styles.choice}>
              <input
                type="checkbox"
                checked={isChecked(option.value)}
                onChange={() => toggle(option.value)}
              />
              <span
                className={classNames(
                  styles.optionLabel,
                  !option.value && styles.emptyValue,
                )}
                title={option.label}
              >
                {option.label}
              </span>
              <span className={styles.optionCount}>{option.count}</span>
            </label>
            <button
              type="button"
              className={styles.optionOnly}
              aria-label={`Only ${option.label}`}
              onClick={() => only(option.value)}
            >
              only
            </button>
          </div>
        ))}
        {shown.length === 0 && <p className={styles.hint}>No values match.</p>}
      </div>
    </div>
  );
}
