import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const read = (file) =>
  fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const background = read('extension/background.js');
const namespace = read('firefox/namespace.js');

const captures = 'http://127.0.0.1:47811/api/captures';

// Objects made inside the extension come from another realm, so a deep equal
// compares their copies.
const plain = (value) => JSON.parse(JSON.stringify(value));

const job = {
  title: 'Developer (m/w/d)',
  company: 'Contoso GmbH',
  url: 'https://jobs.contoso.example/developer',
  source: 'jobs.contoso.example',
};
const tab = {
  id: 7,
  title: 'Developer - Contoso Jobs',
  url: 'https://www.contoso.example/jobs/7',
};

function accepted() {
  return new Response(JSON.stringify({ id: crypto.randomUUID() }), {
    status: 202,
  });
}

function notRunning() {
  throw new TypeError('NetworkError when attempting to fetch resource.');
}

// A made-up extension API that records each call.
function fakeApi({ extract }) {
  const listeners = {};
  const calls = { menus: [], scripts: [], notifications: [] };
  const event = (name) => ({
    addListener: (listener) => (listeners[name] = listener),
  });
  const api = {
    runtime: { onInstalled: event('installed') },
    contextMenus: {
      create: (item) => calls.menus.push(item),
      onClicked: event('menu'),
    },
    action: { onClicked: event('action') },
    scripting: {
      executeScript: async (injection) => {
        calls.scripts.push(injection);
        return extract();
      },
    },
    notifications: {
      create: async (id, options) => {
        calls.notifications.push({ id, options });
        return 'generated id';
      },
    },
  };
  return { api, listeners, calls };
}

// Loads the background as each browser does: Chrome runs background.js with
// its chrome API, and Firefox runs namespace.js first and has both names.
const browsers = {
  Chrome: (fake) => {
    const context = vm.createContext({ chrome: fake.api });
    return { context, scripts: [background] };
  },
  Firefox: (fake) => {
    const unused = fakeApi({ extract: () => [] });
    const context = vm.createContext({ browser: fake.api, chrome: unused.api });
    return { context, scripts: [namespace, background] };
  },
};

function loadExtension(
  browser,
  { answer = accepted, extract = async () => [{ result: job }] } = {},
) {
  const fake = fakeApi({ extract });
  const requests = [];
  const { context, scripts } = browsers[browser](fake);
  Object.assign(context, {
    URL,
    fetch: async (url, options) => {
      requests.push({ url, options });
      return answer();
    },
  });
  for (const script of scripts) vm.runInContext(script, context);
  return { ...fake, requests, context };
}

async function until(condition) {
  for (let tick = 0; tick < 100 && !condition(); tick++) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

for (const browser of Object.keys(browsers)) {
  test(`${browser}: the install adds the menu entry`, () => {
    const extension = loadExtension(browser);

    extension.listeners.installed();

    assert.deepEqual(plain(extension.calls.menus), [
      {
        id: 'send-to-job-manager',
        title: 'Send to Job Manager',
        contexts: ['page', 'selection'],
      },
    ]);
  });

  test(`${browser}: the button sends the job ad of the page`, async () => {
    const extension = loadExtension(browser);

    await extension.listeners.action(tab);

    assert.equal(extension.calls.scripts.length, 1);
    const [injection] = extension.calls.scripts;
    assert.equal(injection.target.tabId, tab.id);
    assert.equal(typeof extension.context.extractJob, 'function');
    assert.equal(injection.func, extension.context.extractJob);
    assert.equal(extension.requests.length, 1);
    const [{ url, options }] = extension.requests;
    assert.equal(url, captures);
    assert.equal(options.method, 'POST');
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(options.body), job);
    assert.deepEqual(extension.calls.notifications, []);
  });

  test(`${browser}: the menu entry sends the job ad of the page`, async () => {
    const extension = loadExtension(browser);

    extension.listeners.menu({ menuItemId: 'send-to-job-manager' }, tab);
    await until(() => extension.requests.length > 0);

    assert.deepEqual(JSON.parse(extension.requests[0].options.body), job);
  });

  test(`${browser}: another menu entry sends nothing`, async () => {
    const extension = loadExtension(browser);

    extension.listeners.menu({ menuItemId: 'another-entry' }, tab);
    await until(() => false);

    assert.deepEqual(extension.requests, []);
  });

  test(`${browser}: a page closed to scripts sends the tab`, async () => {
    const extension = loadExtension(browser, {
      extract: async () => {
        throw new Error('Missing host permission for the tab');
      },
    });

    await extension.listeners.action(tab);

    assert.deepEqual(JSON.parse(extension.requests[0].options.body), {
      title: tab.title,
      url: tab.url,
      source: 'contoso.example',
    });
  });

  test(`${browser}: a stopped app gets a notification`, async () => {
    const extension = loadExtension(browser, { answer: notRunning });

    await extension.listeners.action(tab);

    assert.deepEqual(plain(extension.calls.notifications), [
      {
        id: '',
        options: {
          type: 'basic',
          iconUrl: 'icons/icon128.png',
          title: 'Job Manager is not running',
          message:
            'Start the Job Manager app, then try again. ' +
            '(NetworkError when attempting to fetch resource.)',
        },
      },
    ]);
  });

  test(`${browser}: a refusal shows the detail of the app`, async () => {
    const problem = {
      title: 'Forbidden',
      detail: 'The origin is not allowed.',
    };
    const extension = loadExtension(browser, {
      answer: () =>
        new Response(JSON.stringify(problem), {
          status: 403,
          headers: { 'Content-Type': 'application/problem+json' },
        }),
    });

    await extension.listeners.action(tab);

    assert.equal(extension.calls.notifications.length, 1);
    const [{ id, options }] = extension.calls.notifications;
    assert.equal(id, '');
    assert.equal(options.title, 'Job Manager did not take the job ad');
    assert.equal(options.message, problem.detail);
  });

  test(`${browser}: a refusal without a problem shows the status`, async () => {
    const extension = loadExtension(browser, {
      answer: () => new Response('Bad gateway', { status: 502 }),
    });

    await extension.listeners.action(tab);

    assert.equal(extension.calls.notifications[0].id, '');
    assert.equal(extension.calls.notifications[0].options.message, 'HTTP 502');
  });
}
