// Loads before background.js, which calls the extension API as Chrome names
// it. Firefox gives its own promise-based API the name browser.
globalThis.chrome = browser;
