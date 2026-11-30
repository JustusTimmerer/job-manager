import { type ReactNode, useId } from 'react';

import { Field } from '../../../shared/components/Field';
import type { ApplicationResponse } from '../../applications/types';
import type { Choice } from '../hooks/useMailAttach';
import type { SuggestedApplication } from '../logic/attachCandidates';
import styles from './ApplicationChoice.module.css';
import { PickOption } from './PickOption';

interface ApplicationChoiceProps {
  suggested: SuggestedApplication[];
  others: ApplicationResponse[];
  choice: Choice;
  onChoose: (choice: Choice) => void;
  search: string;
  onSearch: (search: string) => void;
  newCompany: string;
  onNewCompany: (company: string) => void;
  newTitle: string;
  onNewTitle: (title: string) => void;
  children: ReactNode;
}

export function ApplicationChoice({
  suggested,
  others,
  choice,
  onChoose,
  search,
  onSearch,
  newCompany,
  onNewCompany,
  newTitle,
  onNewTitle,
  children,
}: ApplicationChoiceProps) {
  const suggestedHeading = useId();
  const allHeading = useId();
  const renderOption = (application: ApplicationResponse, reason?: string) => (
    <PickOption
      key={application.id}
      checked={choice?.type === 'existing' && choice.id === application.id}
      onSelect={() => onChoose({ type: 'existing', id: application.id })}
      reason={reason}
      status={application.status}
    >
      <strong>{application.company}</strong> – {application.title}
    </PickOption>
  );

  return (
    <section className={styles.choice}>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>Attach to</legend>
        {suggested.length > 0 && (
          <div
            role="group"
            aria-labelledby={suggestedHeading}
            className={styles.list}
          >
            <h3 id={suggestedHeading} className={styles.heading}>
              Suggested
            </h3>
            {suggested.map(({ suggestion, application }) =>
              renderOption(application, suggestion.reason),
            )}
          </div>
        )}
        <div role="group" aria-labelledby={allHeading} className={styles.list}>
          <h3 id={allHeading} className={styles.heading}>
            All applications
          </h3>
          <input
            type="search"
            aria-label="Search applications"
            placeholder="Search applications…"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
          />
          <div className={styles.pickList}>
            {others.map((application) => renderOption(application))}
            {others.length === 0 && (
              <p className={styles.noMatch}>No other application matches.</p>
            )}
          </div>
        </div>
        <PickOption
          checked={choice?.type === 'new'}
          onSelect={() => onChoose({ type: 'new' })}
        >
          <strong>New application</strong>
        </PickOption>
      </fieldset>
      {choice?.type === 'new' && (
        <div className={styles.newFields}>
          <Field label="Company *">
            <input
              value={newCompany}
              onChange={(e) => onNewCompany(e.target.value)}
            />
          </Field>
          <Field label="Job title *">
            <input
              value={newTitle}
              onChange={(e) => onNewTitle(e.target.value)}
            />
          </Field>
        </div>
      )}
      {children}
    </section>
  );
}
