import { describe, expect, it } from 'vitest';

import { mailWithHiddenLinks } from '../testing/hiddenLinks';
import { mailDocument } from './mailDocument';

const linksIn = (html: string) =>
  new DOMParser().parseFromString(html, 'text/html').querySelectorAll('link')
    .length;

describe('mailDocument', () => {
  it('blocks remote content and opens links in a new window', () => {
    const framed = mailDocument('<p>Hallo</p>') ?? '';

    expect(framed).toContain("default-src 'none'; img-src data:");
    expect(framed).toContain('<base target="_blank">');
    expect(framed.endsWith('<p>Hallo</p>')).toBe(true);
  });

  it('turns off DNS prefetching before the mail', () => {
    const framed =
      mailDocument(
        '<p><a href="https://opened.tracker.example">Stelle ansehen</a></p>',
      ) ?? '';

    const control = framed.indexOf(
      '<meta http-equiv="x-dns-prefetch-control" content="off">',
    );
    expect(control).toBeGreaterThan(-1);
    expect(control).toBeLessThan(framed.indexOf('opened.tracker.example'));
  });

  it('leaves out the link elements of the mail', () => {
    const framed =
      mailDocument(
        '<html><head>' +
          '<link rel="dns-prefetch" href="//first.tracker.example">' +
          '<LINK rel=preconnect href="https://second.tracker.example">' +
          '</head><body><p>Hallo</p>' +
          '<link rel="prefetch" href="https://third.tracker.example" />' +
          '</body></html>',
      ) ?? '';

    expect(framed).not.toContain('tracker.example');
    expect(framed).toContain('<p>Hallo</p>');
  });

  it('leaves out a link element that only a second parse makes', () => {
    const framed = mailDocument(mailWithHiddenLinks(1));

    expect(framed).not.toBeNull();
    expect(linksIn(framed ?? '')).toBe(0);
    expect(framed).not.toContain('tracker.example');
  });

  it('gives no formatted mail when each parse makes a new link element', () => {
    expect(mailDocument(mailWithHiddenLinks(3))).toBeNull();
  });
});
