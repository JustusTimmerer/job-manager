// One query object for the whole page, so a test can turn the system theme of
// the page dark after the theme module has read the query.
const darkQuery = {
  matches: false,
  media: '(prefers-color-scheme: dark)',
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
};

export const matchMediaOfThePage = () => darkQuery;

export function showDarkPage(dark: boolean) {
  darkQuery.matches = dark;
}
