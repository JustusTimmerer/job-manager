// A key pressed in the frame stays in the frame's window. Escape goes on to
// the page, so the dialog around the mail closes as it does elsewhere.
export function passEscapeOut(frameDocument: Document, frameElement: Element) {
  frameDocument.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    frameElement.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    );
  });
}
