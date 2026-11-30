import { describe, expect, it } from 'vitest';

import { passEscapeOut } from './mailFrame';

function framed() {
  const frameDocument = document.implementation.createHTMLDocument('mail');
  const frameElement = document.createElement('iframe');
  document.body.append(frameElement);
  passEscapeOut(frameDocument, frameElement);
  const keys: string[] = [];
  document.addEventListener('keydown', (event) => keys.push(event.key), {
    once: true,
  });
  return { frameDocument, keys };
}

function press(target: Document, key: string) {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
  });
  target.body.dispatchEvent(event);
  return event;
}

describe('passEscapeOut', () => {
  it('passes an Escape in the mail on to the page', () => {
    const { frameDocument, keys } = framed();

    const event = press(frameDocument, 'Escape');

    expect(keys).toEqual(['Escape']);
    expect(event.defaultPrevented).toBe(true);
  });

  it('keeps other keys in the mail', () => {
    const { frameDocument, keys } = framed();

    const event = press(frameDocument, 'a');

    expect(keys).toEqual([]);
    expect(event.defaultPrevented).toBe(false);
  });
});
