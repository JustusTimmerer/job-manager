// The window of Job Manager opens the page with its key in the fragment of
// the address. A browser extension cannot read the page of the window, so
// the key shows that a request comes from it. A reload keeps the fragment.
export function windowKeyHeaders(): Record<string, string> {
  const key = new URLSearchParams(window.location.hash.slice(1)).get(
    'windowKey',
  );
  return key ? { 'X-Window-Key': key } : {};
}
