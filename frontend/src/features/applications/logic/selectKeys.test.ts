import { describe, expect, it } from 'vitest';

import {
  isSearching,
  isSearchKey,
  movesThroughEntries,
  opensTheList,
} from './selectKeys';

const press = (
  key: string,
  modifiers: Partial<Record<'altKey' | 'ctrlKey' | 'metaKey', boolean>> = {},
  timeStamp = 0,
) => ({
  key,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  timeStamp,
  ...modifiers,
});

describe('movesThroughEntries', () => {
  it.each([
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Home',
    'End',
    'PageUp',
    'PageDown',
    'r',
    'Ü',
    '3',
  ])('is true for %s', (key) => {
    expect(movesThroughEntries(press(key), false)).toBe(true);
  });

  it.each(['Enter', 'Tab', 'Escape', ' ', 'F4', 'Shift'])(
    'is false for %j',
    (key) => {
      expect(movesThroughEntries(press(key), false)).toBe(false);
    },
  );

  it.each([{ altKey: true }, { ctrlKey: true }, { metaKey: true }])(
    'is false for an arrow with %o',
    (modifiers) => {
      expect(movesThroughEntries(press('ArrowDown', modifiers), false)).toBe(
        false,
      );
    },
  );

  it('is true for Space during a type-ahead search', () => {
    expect(movesThroughEntries(press(' '), true)).toBe(true);
  });
});

describe('opensTheList', () => {
  it.each([
    press('ArrowDown', { altKey: true }),
    press('ArrowUp', { altKey: true }),
    press('F4'),
    press(' '),
  ])('is true for %o', (keyPress) => {
    expect(opensTheList(keyPress, false)).toBe(true);
  });

  it.each([
    press('ArrowDown'),
    press('ArrowLeft', { altKey: true }),
    press('Enter'),
    press('Escape'),
    press('r'),
  ])('is false for %o', (keyPress) => {
    expect(opensTheList(keyPress, false)).toBe(false);
  });

  it('is false for Space during a type-ahead search', () => {
    expect(opensTheList(press(' '), true)).toBe(false);
  });
});

describe('isSearchKey', () => {
  it.each([
    ['r', false],
    ['3', false],
    [' ', true],
  ])('is true for %j while searching is %s', (key, searching) => {
    expect(isSearchKey(press(key), searching)).toBe(true);
  });

  it.each([
    [press(' '), false],
    [press('ArrowDown'), true],
    [press('r', { ctrlKey: true }), true],
  ])('is false for %o while searching is %s', (keyPress, searching) => {
    expect(isSearchKey(keyPress, searching)).toBe(false);
  });
});

describe('isSearching', () => {
  it.each([
    [999, true],
    [1000, false],
  ])('%i ms after the last search key is %s', (elapsed, expected) => {
    expect(isSearching(press(' ', {}, 5000 + elapsed), 5000)).toBe(expected);
  });

  it('is false before the first search key', () => {
    expect(isSearching(press(' ', {}, 5000), Number.NEGATIVE_INFINITY)).toBe(
      false,
    );
  });
});
