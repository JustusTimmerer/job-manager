// Remote content is blocked: images in mails often track when a mail is opened.
const MAIL_CSP =
  "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:";

const MAIL_HEAD =
  '<!doctype html><meta charset="utf-8">' +
  `<meta http-equiv="Content-Security-Policy" content="${MAIL_CSP}">` +
  '<meta http-equiv="x-dns-prefetch-control" content="off">' +
  '<base target="_blank">';

const CHECKS = 3;

// A link element can ask for a host lookup or a connection, which the CSP does
// not stop. A new parse can make a new one. This checks at most three times.
export function mailDocument(html: string): string | null {
  let framed = MAIL_HEAD + html;
  for (let check = 1; check <= CHECKS; check++) {
    const parsed = new DOMParser().parseFromString(framed, 'text/html');
    const links = parsed.querySelectorAll('link');
    if (links.length === 0) return framed;
    if (check === CHECKS) break;
    for (const link of links) link.remove();
    framed = `<!doctype html>${parsed.documentElement.outerHTML}`;
  }
  return null;
}
