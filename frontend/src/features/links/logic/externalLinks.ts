import { errorMessage } from '../../../shared/logic/errors';
import { LINK_FAILED, LINK_OPENED } from '../../../shared/logic/linkEvents';
import { linksApi } from '../api';

const CANNOT_OPEN = 'This link type cannot be opened from Job Manager.';
const LEADS_TO_APP =
  'This link leads to Job Manager itself, so it does not open from a mail.';

function report(reporter: Element, type: string, message: string) {
  reporter.dispatchEvent(
    new CustomEvent(type, { bubbles: true, detail: message }),
  );
}

// The desktop window cannot open new windows, so the server opens the link
// with the program that the system assigns to it.
async function openExternal(url: URL, reporter: Element) {
  try {
    await linksApi.openExternal(url.href);
    report(
      reporter,
      LINK_OPENED,
      url.protocol === 'mailto:'
        ? 'Opened in your mail program.'
        : 'Opened in your browser.',
    );
  } catch (error) {
    report(
      reporter,
      LINK_FAILED,
      `The link could not be opened. ${errorMessage(error)}`,
    );
  }
}

// The base address of a mail frame is the app, so a jump inside the mail is
// done here and never resolved to an address.
function jumpInside(mail: Document, fragment: string) {
  if (fragment === '' || fragment.toLowerCase() === 'top') {
    mail.defaultView?.scrollTo(0, 0);
    return;
  }
  const name = (() => {
    try {
      return decodeURIComponent(fragment);
    } catch {
      return fragment;
    }
  })();
  (
    mail.getElementById(name) ?? mail.getElementsByName(name)[0]
  )?.scrollIntoView();
}

const XLINK = 'http://www.w3.org/1999/xlink';

// Targets in the mail frame come from another realm, so instanceof fails.
// SVG links keep their address in an attribute, not in `href`.
function linkOf(target: EventTarget | null) {
  const element = target as Partial<Element> | null;
  return element?.closest?.('a, area') ?? null;
}

function addressOf(link: Element) {
  return link.getAttribute('href') ?? link.getAttributeNS(XLINK, 'href');
}

interface LinkHandlerOptions {
  strict?: boolean;
  // Where the result goes. A link inside a frame reports to the frame
  // element, which lies in the page.
  reporter?: Element;
}

// The capture phase runs first, so links whose handlers stop the event still
// open. With strict, no link navigates the document itself: a web or mail
// link opens outside, a jump stays inside, and any other link says why it
// does not open.
export function installExternalLinkHandler(
  targetDocument: Document,
  { strict = false, reporter }: LinkHandlerOptions = {},
) {
  const onClick = (event: MouseEvent) => {
    const link = linkOf(event.target);
    if (!link) return;
    if (strict) event.preventDefault();
    const address = addressOf(link);
    if (address === null) return;
    if (!strict && link.hasAttribute('download')) return;
    if (strict && address.startsWith('#')) {
      jumpInside(targetDocument, address.slice(1));
      return;
    }
    const target = reporter ?? link;
    let url: URL;
    try {
      url = new URL(address, link.baseURI);
    } catch {
      if (strict) report(target, LINK_FAILED, CANNOT_OPEN);
      return;
    }
    const isWebLink = url.protocol === 'http:' || url.protocol === 'https:';
    if (isWebLink && url.origin === window.location.origin) {
      if (strict) report(target, LINK_FAILED, LEADS_TO_APP);
      return;
    }
    event.preventDefault();
    if (isWebLink || (strict && url.protocol === 'mailto:'))
      void openExternal(url, target);
    else if (strict) report(target, LINK_FAILED, CANNOT_OPEN);
  };
  targetDocument.addEventListener('click', onClick, true);
  return () => targetDocument.removeEventListener('click', onClick, true);
}
