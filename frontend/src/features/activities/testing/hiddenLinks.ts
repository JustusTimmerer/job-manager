const link = (index: number) =>
  `<link rel="preconnect" href="https://host${String(index)}.tracker.example">`;

// A style element under MathML holds its next link as text, so each parse and
// write-out of the mail makes one more HTML link element.
const hide = (rest: string) => `<math><mtext><table><mglyph><style><p>${rest}`;

export function mailWithHiddenLinks(count: number): string {
  let mail = link(count);
  for (let index = count - 1; index >= 0; index--)
    mail = link(index) + hide(mail);
  return mail;
}
