export interface KeyPress {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  timeStamp: number;
}

// Chromium keeps a type-ahead search for one second after each of its keys.
// Within that second, Space is a letter of the search.
const TYPE_AHEAD_MILLISECONDS = 1000;

const MOVING_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

export function isSearching({ timeStamp }: KeyPress, lastSearchKeyAt: number) {
  return timeStamp - lastSearchKeyAt < TYPE_AHEAD_MILLISECONDS;
}

export function isSearchKey(
  { key, altKey, ctrlKey, metaKey }: KeyPress,
  searching: boolean,
) {
  if (altKey || ctrlKey || metaKey || key.length !== 1) return false;
  return key !== ' ' || searching;
}

export function movesThroughEntries(press: KeyPress, searching: boolean) {
  // Alt with an arrow opens the list of a select instead.
  if (press.altKey || press.ctrlKey || press.metaKey) return false;
  return MOVING_KEYS.has(press.key) || isSearchKey(press, searching);
}

export function opensTheList({ key, altKey }: KeyPress, searching: boolean) {
  const isUpOrDown = key === 'ArrowDown' || key === 'ArrowUp';
  return (altKey && isUpOrDown) || key === 'F4' || (key === ' ' && !searching);
}
