import { useRef, useState } from 'react';

import {
  isSearching,
  isSearchKey,
  type KeyPress,
  movesThroughEntries,
  opensTheList,
} from '../logic/selectKeys';

// A select in a row saves a selection: a pointer choice, Enter, or a focus
// loss such as Tab. A walk with the arrow keys or type-ahead only shows it.
// Escape drops the walk, and so does opening the list, which then starts at
// the stored value.
// These rules are observed in Chromium, the engine of the window on Windows.
// WebKitGTK, the engine on Linux, can report the keys of a select differently.
export function useRowChoice<Value>(
  stored: Value,
  save: (value: Value) => void,
) {
  const [walk, setWalk] = useState<{ value: Value } | null>(null);
  const walking = useRef(false);
  const lastSearchKeyAt = useRef(Number.NEGATIVE_INFINITY);

  const dropWalk = () => {
    walking.current = false;
    setWalk(null);
  };

  const select = (value: Value) => {
    dropWalk();
    if (value !== stored) save(value);
  };

  const selectWalk = () => {
    if (walk) select(walk.value);
    else walking.current = false;
  };

  return {
    value: walk ? walk.value : stored,
    change: (value: Value) => {
      if (walking.current) setWalk({ value });
      else select(value);
    },
    keyDown: (press: KeyPress) => {
      const searching = isSearching(press, lastSearchKeyAt.current);
      if (isSearchKey(press, searching))
        lastSearchKeyAt.current = press.timeStamp;
      if (press.key === 'Enter') selectWalk();
      else if (press.key === 'Escape' || opensTheList(press, searching))
        dropWalk();
      else walking.current = movesThroughEntries(press, searching);
    },
    pointerDown: dropWalk,
    blur: selectWalk,
  };
}
