// A link opens through the server, and its result travels as an event that
// bubbles from the link, with the message to show. So the dialog or the page
// that holds the link can show it.
export const LINK_OPENED = 'jobmanager-link-opened';
export const LINK_FAILED = 'jobmanager-link-failed';

export function linkMessage(event: Event): string | null {
  return event instanceof CustomEvent && typeof event.detail === 'string'
    ? event.detail
    : null;
}
