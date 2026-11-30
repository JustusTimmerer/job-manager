import type { ApplicationResponse } from '../../applications/types';
import { countWithPreferredLocation } from '../logic/preferredLocations';
import type { ThemeSetting } from '../logic/theme';
import { PreferredLocations } from './PreferredLocations';
import styles from './StoredSettingsSections.module.css';
import { ThemePicker } from './ThemePicker';

interface StoredSettingsSectionsProps {
  theme: ThemeSetting;
  locations: string[];
  effectiveLocations: string[];
  draft: string;
  applications: ApplicationResponse[];
  onThemeChange: (theme: ThemeSetting) => void;
  onDraftChange: (draft: string) => void;
  onAdd: () => void;
  onRemove: (location: string) => void;
}

export function StoredSettingsSections({
  theme,
  locations,
  effectiveLocations,
  draft,
  applications,
  onThemeChange,
  onDraftChange,
  onAdd,
  onRemove,
}: StoredSettingsSectionsProps) {
  return (
    <>
      <section className={styles.section}>
        <h3>Appearance</h3>
        <p className={styles.hint}>
          System follows the light or dark setting of the computer.
        </p>
        <ThemePicker theme={theme} onChange={onThemeChange} />
      </section>
      <section className={styles.section}>
        <h3>Preferred locations</h3>
        <p className={styles.hint}>
          The list always shows these locations first and marks them with a pin.
          Other locations of an ad hide behind a +N button. &quot;Hamburg&quot;
          also matches &quot;Hamburg (DE)&quot;, &quot;20354 Hamburg&quot; and
          &quot;Hamburg-Altona&quot;. Upper and lower case and umlaut spellings
          do not matter. Use * as a wildcard, for example &quot;Frank*&quot;.
        </p>
        <PreferredLocations
          locations={locations}
          draft={draft}
          matching={countWithPreferredLocation(
            applications,
            effectiveLocations,
          )}
          total={applications.length}
          onDraftChange={onDraftChange}
          onAdd={onAdd}
          onRemove={onRemove}
        />
      </section>
    </>
  );
}
