const GERMANY = /^(de|deu|deutschland|germany)$/i;
const GERMAN_STATES = new Set([
  'baden-württemberg',
  'bayern',
  'berlin',
  'brandenburg',
  'bremen',
  'hamburg',
  'hessen',
  'mecklenburg-vorpommern',
  'niedersachsen',
  'nordrhein-westfalen',
  'rheinland-pfalz',
  'saarland',
  'sachsen',
  'sachsen-anhalt',
  'schleswig-holstein',
  'thüringen',
]);

// "Hamburg, de", "Hamburg, Hamburg, DE" and "Hamburg (DE)" all mean Hamburg.
// Other countries stay, for example "Wien (AT)".
export function normalizeLocation(location: string): string {
  let text = location.trim().replace(/\s*\((de|deutschland|germany)\)$/i, '');
  const parts = text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  const last = () => parts.at(-1) ?? '';
  if (parts.length > 1 && GERMANY.test(last())) parts.pop();
  while (parts.length > 1 && GERMAN_STATES.has(last().toLowerCase()))
    parts.pop();
  text = parts.join(', ');
  return text || location.trim();
}

// Commas do not split, because "Kiel, Schleswig-Holstein" is one location.
// Spelling variants of the same city count once.
export function splitLocations(value: string | null | undefined): string[] {
  const result: string[] = [];
  for (const part of (value ?? '').split(/\s*(?:\/|;|\||·|\n)\s*/)) {
    const location = part.trim() ? normalizeLocation(part) : '';
    if (
      location &&
      !result.some((r) => r.toLowerCase() === location.toLowerCase())
    )
      result.push(location);
  }
  return result;
}

// "München" and "Muenchen" fold to the same text.
function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

const patternCache = new Map<string, RegExp | null>();

// "Hamburg" matches "Hamburg (DE)", "20354 Hamburg" and "Hamburg-Altona",
// but not "Hamburger Hafen". A "*" matches any text, as in "Frank*".
function patternFor(preferred: string): RegExp | null {
  const cached = patternCache.get(preferred);
  if (cached !== undefined) return cached;
  const term = fold(preferred.trim());
  const source = term
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  const pattern = term
    ? new RegExp(`(?:^|[^\\p{L}\\p{N}])${source}(?:$|[^\\p{L}\\p{N}])`, 'u')
    : null;
  patternCache.set(preferred, pattern);
  return pattern;
}

export function matchesPreferred(
  location: string,
  preferred: string[],
): boolean {
  const folded = fold(location);
  return preferred.some((p) => patternFor(p)?.test(folded) ?? false);
}

export interface ArrangedLocations {
  // Locations that match a preferred location. These are always visible.
  preferred: string[];
  // Visible because nothing matched: the first location of the ad.
  first: string | null;
  // Everything else, behind the "+N" button.
  hidden: string[];
}

export function arrangeLocations(
  value: string | null | undefined,
  preferred: string[],
): ArrangedLocations {
  const all = splitLocations(value);
  const hits = all.filter((location) => matchesPreferred(location, preferred));
  if (hits.length > 0)
    return {
      preferred: hits,
      first: null,
      hidden: all.filter((location) => !hits.includes(location)),
    };
  return { preferred: [], first: all[0] ?? null, hidden: all.slice(1) };
}

export function primaryLocation(
  value: string | null | undefined,
  preferred: string[],
): string {
  const arranged = arrangeLocations(value, preferred);
  return arranged.preferred[0] ?? arranged.first ?? '';
}
