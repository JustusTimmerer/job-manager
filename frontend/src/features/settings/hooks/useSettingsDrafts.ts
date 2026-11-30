import { useState } from 'react';

import { addLocationEntries, sameLocations } from '../logic/preferredLocations';
import { applyTheme, type ThemeSetting } from '../logic/theme';

// A draft holds only what the user changed, and the stored value shows
// otherwise. So a read that succeeds after a retry shows the stored values.
export function useSettingsDrafts(
  savedLocations: string[],
  savedTheme: ThemeSetting,
  systemDark: boolean | null | undefined,
) {
  const [chosenTheme, setChosenTheme] = useState<ThemeSetting | null>(null);
  const [editedLocations, setEditedLocations] = useState<string[] | null>(null);
  const [draft, setDraft] = useState('');
  const theme = chosenTheme ?? savedTheme;
  const locations = editedLocations ?? savedLocations;
  const effective = addLocationEntries(locations, draft);
  return {
    theme,
    locations,
    effective,
    draft,
    unsaved: theme !== savedTheme || !sameLocations(effective, savedLocations),
    // The theme previews at once.
    chooseTheme: (next: ThemeSetting) => {
      setChosenTheme(next);
      applyTheme(next, systemDark ?? null);
    },
    setDraft,
    addLocations: () => {
      setEditedLocations(effective);
      setDraft('');
    },
    removeLocation: (location: string) =>
      setEditedLocations(locations.filter((l) => l !== location)),
  };
}
