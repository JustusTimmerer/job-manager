// Runs the extension's extraction on every made-up job ad page and compares
// the result with cases.json.
// Usage: npm test            (all cases)
//        npm test -- jsonld  (only cases whose name contains "jsonld")
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { extractScript, fixturePath, launch } from './browser.mjs';

const caseKeys = ['name', 'fixture', 'select', 'expect'];
const fields = ['title', 'company', 'location', 'employmentType', 'salary'];
const descriptionChecks = ['startsWith', 'includes', 'excludes'];

const filter = process.argv[2] ?? '';
const casesFile = new URL('./cases.json', import.meta.url);
const cases = JSON.parse(fs.readFileSync(casesFile, 'utf8')).filter(
  (testCase) => String(testCase.name).includes(filter),
);
if (cases.length === 0) {
  console.log(`No case name contains ${JSON.stringify(filter)}.`);
  process.exit(1);
}
const script = extractScript();
let failures = 0;

const isObject = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function caseProblems(testCase) {
  const problems = [];
  // A misspelled key checks nothing.
  const unknownCaseKeys = Object.keys(testCase).filter(
    (key) => !caseKeys.includes(key),
  );
  if (unknownCaseKeys.length > 0) {
    problems.push(`unknown keys in the case: ${unknownCaseKeys.join(', ')}`);
  }
  // A capture keeps its JSON-LD only as a template copy, which this runner
  // does not restore.
  if (!String(testCase.fixture).endsWith('.html')) {
    problems.push(
      `${testCase.fixture} is not an .html page. ` +
        'Rebuild the structure that breaks as a small made-up page.',
    );
  }
  // A case without expectations passes without checking anything.
  const { expect } = testCase;
  if (!isObject(expect) || Object.keys(expect).length === 0) {
    problems.push('expect names no field to check.');
    return problems;
  }
  const { description } = expect;
  if (
    'description' in expect &&
    (!isObject(description) || Object.keys(description).length === 0)
  ) {
    problems.push('expect.description names no check.');
  }
  // A misspelled key checks nothing.
  const unknownKeys = [
    ...Object.keys(expect).filter(
      (key) => key !== 'description' && !fields.includes(key),
    ),
    ...Object.keys(isObject(description) ? description : {})
      .filter((key) => !descriptionChecks.includes(key))
      .map((key) => `description.${key}`),
  ];
  if (unknownKeys.length > 0) {
    problems.push(`unknown keys in expect: ${unknownKeys.join(', ')}`);
  }
  // A string would be checked letter by letter.
  for (const key of ['includes', 'excludes']) {
    if (isObject(description) && key in description) {
      if (!Array.isArray(description[key])) {
        problems.push(`expect.description.${key} is not a list.`);
      }
    }
  }
  return problems;
}

function resultProblems(expect, result) {
  const problems = [];
  // A field with null in cases.json must stay empty.
  for (const field of fields) {
    if (!(field in expect)) continue;
    const expected = expect[field];
    const actual = result[field] ?? null;
    if (actual !== expected) {
      problems.push(
        `${field}: expected ${JSON.stringify(expected)}, ` +
          `got ${JSON.stringify(actual)}`,
      );
    }
  }
  const description = result.description ?? '';
  const { startsWith, includes = [], excludes = [] } =
    expect.description ?? {};
  if (startsWith && !description.startsWith(startsWith)) {
    problems.push(
      `description should start with ${JSON.stringify(startsWith)}, ` +
        `starts with ${JSON.stringify(description.slice(0, 80))}`,
    );
  }
  for (const text of includes) {
    if (!description.includes(text)) {
      problems.push(`description misses ${JSON.stringify(text)}`);
    }
  }
  for (const text of excludes) {
    if (description.includes(text)) {
      problems.push(`description contains ${JSON.stringify(text)}`);
    }
  }
  return problems;
}

function report(testCase, problems) {
  if (problems.length === 0) {
    console.log(`PASS ${testCase.name}`);
  } else {
    failures++;
    console.log(`FAIL ${testCase.name}\n  ${problems.join('\n  ')}`);
  }
}

const browser = await launch();
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });
  for (const testCase of cases) {
    const invalid = caseProblems(testCase);
    if (invalid.length > 0) {
      report(testCase, invalid);
      continue;
    }
    const fixtureUrl = pathToFileURL(fixturePath(testCase.fixture)).href;
    await page.goto(fixtureUrl, { waitUntil: 'load' });
    if (testCase.select) {
      await page.evaluate((selector) => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector(selector));
        getSelection().removeAllRanges();
        getSelection().addRange(range);
      }, testCase.select);
    }
    const result = await page.evaluate(script);
    report(testCase, resultProblems(testCase.expect, result));
  }
} finally {
  await browser.close();
}
console.log(`\n${cases.length - failures} of ${cases.length} cases pass.`);
process.exitCode = failures > 0 ? 1 : 0;
