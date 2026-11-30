import { afterEach, describe, expect, it, vi } from 'vitest';

import { focusablesIn, keepTabInside, returnFocus } from './focus';

function dialog(html: string) {
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.append(container);
  return container;
}

function element(container: Element, selector: string) {
  const found = container.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`${selector} is missing.`);
  return found;
}

function tab(container: Element, shiftKey = false) {
  const preventDefault = vi.fn();
  keepTabInside({ key: 'Tab', shiftKey, preventDefault }, container);
  return preventDefault.mock.calls.length > 0;
}

const DIALOG = `
  <h2 tabindex="-1">Settings</h2>
  <button id="close">Close</button>
  <input id="name" aria-label="Name">
  <button id="save">Save</button>`;

afterEach(() => {
  document.body.replaceChildren();
});

describe('keepTabInside', () => {
  it('moves Shift+Tab from the focused heading to the last tab stop', () => {
    const container = dialog(DIALOG);
    element(container, 'h2').focus();

    expect(tab(container, true)).toBe(true);
    expect(document.activeElement).toBe(element(container, '#save'));
  });

  it('leaves Tab from the focused heading to the browser', () => {
    const container = dialog(DIALOG);
    element(container, 'h2').focus();

    expect(tab(container)).toBe(false);
  });

  it('wraps Tab from the last tab stop to the first', () => {
    const container = dialog(DIALOG);
    element(container, '#save').focus();

    expect(tab(container)).toBe(true);
    expect(document.activeElement).toBe(element(container, '#close'));
  });

  it('wraps Shift+Tab from the first tab stop to the last', () => {
    const container = dialog(DIALOG);
    element(container, '#close').focus();

    expect(tab(container, true)).toBe(true);
    expect(document.activeElement).toBe(element(container, '#save'));
  });

  it('leaves Tab between two tab stops to the browser', () => {
    const container = dialog(DIALOG);
    element(container, '#name').focus();

    expect(tab(container)).toBe(false);
    expect(tab(container, true)).toBe(false);
  });

  it('wraps past a tab stop that a hidden part holds', () => {
    const container = dialog(`
      <button id="close">Close</button>
      <button id="save">Save</button>
      <div hidden><button id="hidden">Hidden</button></div>`);
    element(container, '#save').focus();

    expect(tab(container)).toBe(true);
    expect(document.activeElement).toBe(element(container, '#close'));
  });
});

describe('focusablesIn', () => {
  it('leaves out disabled controls and the content of hidden parts', () => {
    const container = dialog(`
      <button id="open">Open</button>
      <button disabled>Off</button>
      <div hidden><input aria-label="Notes"></div>
      <span tabindex="-1">Not a stop</span>`);

    expect(focusablesIn(container).map((found) => found.id)).toEqual(['open']);
  });
});

describe('returnFocus', () => {
  const PAGE = `
    <main tabindex="-1"><button id="opener">Edit</button></main>
    <button id="elsewhere">Close</button>`;

  it('gives the focus back to the element that had it', () => {
    const page = dialog(PAGE);
    const opener = element(page, '#opener');
    element(page, '#elsewhere').focus();

    returnFocus(opener);

    expect(document.activeElement).toBe(opener);
  });

  it('moves the focus to the main region when the opener is gone', () => {
    const page = dialog(PAGE);
    const opener = element(page, '#opener');
    element(page, '#elsewhere').focus();
    opener.remove();

    returnFocus(opener);

    expect(document.activeElement).toBe(element(page, 'main'));
  });

  it('moves the focus to the main region when no element had it', () => {
    const page = dialog(PAGE);
    element(page, '#elsewhere').focus();

    returnFocus(document.body);

    expect(document.activeElement).toBe(element(page, 'main'));
  });
});
