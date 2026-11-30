import { type MouseEvent, useState } from 'react';

import { classNames } from '../../../shared/styles/classNames';
import { arrangeLocations } from '../logic/locations';
import styles from './LocationCell.module.css';
import { PinIcon } from './PinIcon';

interface LocationCellProps {
  value: string | null;
  preferred: string[];
  company: string;
}

export function LocationCell({ value, preferred, company }: LocationCellProps) {
  const [expanded, setExpanded] = useState(false);
  const arranged = arrangeLocations(value, preferred);
  if (arranged.preferred.length === 0 && !arranged.first)
    return <span className={styles.missing}>–</span>;

  const toggle = (e: MouseEvent) => {
    e.stopPropagation();
    setExpanded(!expanded);
  };

  return (
    <div className={styles.locations}>
      {arranged.preferred.map((location) => (
        <span
          key={location}
          className={classNames(styles.location, styles.preferred)}
          title="Preferred location"
        >
          <PinIcon />
          {location}
        </span>
      ))}
      {arranged.first && (
        <span className={styles.location}>{arranged.first}</span>
      )}
      {expanded &&
        arranged.hidden.map((location) => (
          <span
            key={location}
            className={classNames(styles.location, styles.other)}
          >
            {location}
          </span>
        ))}
      {arranged.hidden.length > 0 && (
        <button
          className={styles.toggle}
          onClick={toggle}
          title={expanded ? 'Show fewer locations' : arranged.hidden.join('\n')}
          aria-expanded={expanded}
          aria-label={
            expanded
              ? `Show less of the locations of ${company}`
              : `+${arranged.hidden.length} more locations of ${company}`
          }
        >
          {expanded ? 'less' : `+${arranged.hidden.length}`}
        </button>
      )}
    </div>
  );
}
