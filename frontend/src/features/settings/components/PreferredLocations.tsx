import styles from './PreferredLocations.module.css';

interface PreferredLocationsProps {
  locations: string[];
  draft: string;
  matching: number;
  total: number;
  onDraftChange: (draft: string) => void;
  onAdd: () => void;
  onRemove: (location: string) => void;
}

export function PreferredLocations({
  locations,
  draft,
  matching,
  total,
  onDraftChange,
  onAdd,
  onRemove,
}: PreferredLocationsProps) {
  return (
    <>
      <div className={styles.chipList}>
        {locations.map((location) => (
          <span key={location} className={styles.chip}>
            {location}
            <button
              type="button"
              aria-label={`Remove ${location}`}
              onClick={() => onRemove(location)}
            >
              ×
            </button>
          </span>
        ))}
        {locations.length === 0 && (
          <span className={styles.hint}>No preferred locations yet.</span>
        )}
      </div>
      <div className={styles.chipInput}>
        <input
          value={draft}
          aria-label="Add a preferred location"
          placeholder="Add a location, for example Hamburg or Remote"
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onAdd();
            }
          }}
        />
        <button type="button" onClick={onAdd} disabled={!draft.trim()}>
          Add
        </button>
      </div>
      <p className={styles.hint}>
        {matching} of {total} applications have a preferred location.
      </p>
    </>
  );
}
