import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const source = fs.readFileSync(
  new URL('../../thunderbird/background.js', import.meta.url),
  'utf8',
);

const mailImports = 'http://127.0.0.1:47811/api/mail-imports';

// Objects made inside the add-in come from another realm, so a deep equal
// compares their copies.
const plain = (value) => JSON.parse(JSON.stringify(value));

function mail(id, subject, extra = {}) {
  return {
    id,
    subject,
    author: 'Anna Schmidt <anna.schmidt@contoso-gmbh.example>',
    folder: { specialUse: ['inbox'] },
    ...extra,
  };
}

function accepted() {
  return new Response(JSON.stringify({ id: crypto.randomUUID() }), {
    status: 202,
  });
}

function refused(status, problem) {
  return new Response(JSON.stringify(problem), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

function notRunning() {
  throw new TypeError('NetworkError when attempting to fetch resource.');
}

// Answers only when the request is aborted, as fetch does.
function stalled(options) {
  return new Promise((resolve, reject) => {
    options.signal?.addEventListener('abort', () =>
      reject(options.signal.reason),
    );
  });
}

// A stand-in for AbortSignal.timeout whose deadlines the test expires.
function controlledDeadlines() {
  const deadlines = [];
  return {
    deadlines,
    timeout: (milliseconds) => {
      const controller = new AbortController();
      deadlines.push({
        milliseconds,
        expire: () =>
          controller.abort(
            new DOMException('The operation timed out.', 'TimeoutError'),
          ),
      });
      return controller.signal;
    },
  };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

// Loads background.js with a made-up Thunderbird and a made-up Job Manager.
function loadAddIn({
  answer = accepted,
  identities = [{ email: 'Alex@Example.com' }],
  pages = {},
  unreadable = [],
  abortSignal = AbortSignal,
} = {}) {
  const listeners = {};
  const calls = { menus: [], requests: [], notifications: [], raw: [] };
  const messenger = {
    runtime: {
      onInstalled: {
        addListener: (listener) => (listeners.installed = listener),
      },
    },
    menus: {
      create: (item) => calls.menus.push(item),
      onClicked: { addListener: (listener) => (listeners.menu = listener) },
    },
    messageDisplayAction: {
      onClicked: { addListener: (listener) => (listeners.display = listener) },
    },
    messageDisplay: {
      getDisplayedMessages: async (tabId) => pages[`tab ${tabId}`],
    },
    messages: {
      continueList: async (listId) => pages[listId],
      getRaw: async (id, options) => {
        calls.raw.push({ id, options });
        if (unreadable.includes(id)) {
          throw new Error('The message was not found.');
        }
        return new Blob([`Message-ID: <${id}@contoso-gmbh.example>\r\n`]);
      },
    },
    identities: {
      list: async () => {
        if (identities instanceof Error) {
          throw identities;
        }
        return identities;
      },
    },
    notifications: {
      create: async (options) => calls.notifications.push(options),
    },
  };
  const fetch = async (url, options) => {
    calls.requests.push({ url, ...options });
    return answer(calls.requests.length, options);
  };
  const context = vm.createContext({
    messenger,
    fetch,
    AbortSignal: abortSignal,
    console: { error: () => {} },
  });
  vm.runInContext(source, context);
  return {
    calls,
    install: (reason) => listeners.installed({ reason }),
    clickMenu: (page) =>
      listeners.menu({ menuItemId: 'send-to-job-manager', selectedMessages: page }),
    clickDisplayAction: (tabId) => listeners.display({ id: tabId }),
  };
}

function onlyNotification(calls) {
  assert.equal(calls.notifications.length, 1);
  const [{ title, message }] = calls.notifications;
  return { title, message };
}

test('Menu entry is created only when the add-in is installed or updated', async () => {
  for (const reason of ['install', 'update']) {
    const addIn = loadAddIn();
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(addIn.calls.menus, [], 'a start creates no entry');

    addIn.install(reason);

    assert.deepEqual(plain(addIn.calls.menus), [
      {
        id: 'send-to-job-manager',
        title: 'Send to Job Manager',
        contexts: ['message_list'],
      },
    ]);
  }
});

test('Send selected mails posts each mail file and shows nothing', async () => {
  const addIn = loadAddIn();

  await addIn.clickMenu({
    messages: [mail(1, 'Termin bestätigt'), mail(2, 'Einladung')],
  });

  const [first, second] = addIn.calls.requests;
  assert.equal(addIn.calls.requests.length, 2);
  assert.equal(first.url, mailImports);
  assert.equal(first.method, 'POST');
  assert.deepEqual(plain(first.headers), {
    'Content-Type': 'application/octet-stream',
    'X-File-Name': 'Termin%20best%C3%A4tigt.eml',
    'X-Mail-Direction': 'incoming',
    'X-Own-Addresses': 'alex@example.com',
  });
  assert.equal(
    await first.body.text(),
    'Message-ID: <1@contoso-gmbh.example>\r\n',
  );
  assert.equal(second.headers['X-File-Name'], 'Einladung.eml');
  assert.deepEqual(plain(addIn.calls.raw[0].options), { data_format: 'File' });
  assert.deepEqual(addIn.calls.notifications, []);
});

test('Send selected mails reads every page of a long selection', async () => {
  const addIn = loadAddIn({
    pages: {
      'list-1': { id: 'list-2', messages: [mail(2, 'Zwei')] },
      'list-2': { id: null, messages: [mail(3, 'Drei')] },
    },
  });

  await addIn.clickMenu({ id: 'list-1', messages: [mail(1, 'Eins')] });

  assert.deepEqual(
    addIn.calls.raw.map((call) => call.id),
    [1, 2, 3],
  );
  assert.equal(addIn.calls.requests.length, 3);
});

test('Send displayed mail posts the mail of that tab', async () => {
  const addIn = loadAddIn({
    pages: { 'tab 7': { id: null, messages: [mail(4, 'Absage')] } },
  });

  await addIn.clickDisplayAction(7);

  assert.deepEqual(
    addIn.calls.raw.map((call) => call.id),
    [4],
  );
  assert.equal(addIn.calls.requests.length, 1);
  assert.deepEqual(addIn.calls.notifications, []);
});

test('Mail direction is outgoing from the Sent folder or an own address', async () => {
  const addIn = loadAddIn({
    identities: [{ email: ' Alex@Example.com ' }, { email: 'alex@example.com' }],
  });

  await addIn.clickMenu({
    messages: [
      mail(1, 'Bewerbung', { folder: { specialUse: ['sent'] }, author: 'x@y.example' }),
      mail(2, 'Rückfrage', { author: 'Alex <ALEX@example.com>' }),
      mail(3, 'Antwort'),
      mail(4, 'Ohne Ordner', { folder: undefined, author: undefined }),
    ],
  });

  assert.deepEqual(
    addIn.calls.requests.map((request) => request.headers['X-Mail-Direction']),
    ['outgoing', 'outgoing', 'incoming', 'incoming'],
  );
  assert.equal(
    addIn.calls.requests[0].headers['X-Own-Addresses'],
    'alex@example.com',
  );
});

test('Mail direction reads the address behind a quoted name or a comment', async () => {
  const addIn = loadAddIn();

  await addIn.clickMenu({
    messages: [
      mail(1, 'Quoted', { author: '"Alex <work>" <alex@example.com>' }),
      mail(2, 'Comment', { author: 'Alex (at <work>) <ALEX@example.com>' }),
      mail(3, 'Bare', { author: 'alex@example.com (Alex <work>)' }),
      mail(4, 'Escaped', {
        author: '"Alex \\" <alex@example.com>" <anna@contoso-gmbh.example>',
      }),
      mail(5, 'Nested', { author: 'Alex (a (b) <work>) <alex@example.com>' }),
      mail(6, 'Unclosed', { author: 'Alex <alex@example.com' }),
    ],
  });

  assert.deepEqual(
    addIn.calls.requests.map((request) => request.headers['X-Mail-Direction']),
    ['outgoing', 'outgoing', 'outgoing', 'incoming', 'outgoing', 'outgoing'],
  );
});

test('Mail without own identities sends no own addresses', async () => {
  const addIn = loadAddIn({ identities: [{ email: '' }, {}] });

  await addIn.clickMenu({ messages: [mail(1, 'Termin')] });

  assert.equal('X-Own-Addresses' in addIn.calls.requests[0].headers, false);
});

test('File name replaces characters that Windows refuses', async () => {
  const addIn = loadAddIn();
  const long = 'ä'.repeat(99) + '👍🏽' + 'b';

  await addIn.clickMenu({
    messages: [
      mail(1, ' Re: a/b\\c*?"<>|\u0007. '),
      mail(2, ''),
      mail(3, '...'),
      mail(4, long),
    ],
  });

  assert.deepEqual(
    addIn.calls.requests.map((request) =>
      decodeURIComponent(request.headers['X-File-Name']),
    ),
    ['Re_ a_b_c_______.eml', 'mail.eml', 'mail.eml', 'ä'.repeat(99) + '.eml'],
  );
});

test('Job Manager not running sends nothing more and says so', async () => {
  const addIn = loadAddIn({ answer: notRunning });

  await addIn.clickMenu({ messages: [mail(1, 'Eins'), mail(2, 'Zwei')] });

  assert.equal(addIn.calls.requests.length, 1);
  assert.deepEqual(onlyNotification(addIn.calls), {
    title: 'Job Manager is not running',
    message: 'Start Job Manager and try again.',
  });
});

test('Job Manager stopping midway lists the mails not sent', async () => {
  const addIn = loadAddIn({
    answer: (count) =>
      count === 1
        ? accepted()
        : count === 2
          ? refused(422, { detail: 'The mail file is empty.' })
          : notRunning(),
  });

  await addIn.clickMenu({
    messages: [mail(1, 'Eins'), mail(2, 'Zwei'), mail(3, 'Drei'), mail(4, '')],
  });

  assert.deepEqual(onlyNotification(addIn.calls), {
    title: 'Job Manager does not answer',
    message:
      'Sent: 1 of 4 mails. Start Job Manager, then send these mails again:\n'
      + 'Drei\n(no subject)\n'
      + 'Failed:\nZwei: The mail file is empty.',
  });
});

test('Refused mail shows the reason of Job Manager', async () => {
  const addIn = loadAddIn({
    answer: (count) =>
      count === 1
        ? refused(403, { title: 'Forbidden', detail: 'Not from here.' })
        : count === 2
          ? refused(500, { title: 'An error occurred.' })
          : new Response('', { status: 503 }),
  });

  await addIn.clickMenu({
    messages: [mail(1, 'Eins'), mail(2, 'Zwei'), mail(3, 'Drei')],
  });

  assert.deepEqual(onlyNotification(addIn.calls), {
    title: 'Job Manager did not take some mails',
    message:
      'Eins: Not from here.\nZwei: An error occurred.\nDrei: HTTP 503\n'
      + 'Sent: 0 of 3 mails.',
  });
});

test('Many refused mails show the first five and a count', async () => {
  const addIn = loadAddIn({
    answer: () => refused(422, { detail: 'Empty.' }),
  });
  const messages = [1, 2, 3, 4, 5, 6, 7].map((id) => mail(id, `Mail ${id}`));

  await addIn.clickMenu({ messages });

  assert.equal(
    onlyNotification(addIn.calls).message,
    'Mail 1: Empty.\nMail 2: Empty.\nMail 3: Empty.\nMail 4: Empty.\n'
      + 'Mail 5: Empty.\n... and 2 more mails.\nSent: 0 of 7 mails.',
  );
});

test('Job Manager answering too late counts as a failed mail', async () => {
  const clock = controlledDeadlines();
  const addIn = loadAddIn({
    abortSignal: clock,
    answer: (count, options) => (count === 1 ? stalled(options) : accepted()),
  });

  const sending = addIn.clickMenu({
    messages: [mail(1, 'Eins'), mail(2, 'Zwei')],
  });
  await settle();
  assert.deepEqual(
    clock.deadlines.map((deadline) => deadline.milliseconds),
    [100_000],
  );
  assert.equal(addIn.calls.requests.length, 1, 'the next mail waits');
  clock.deadlines[0].expire();
  await sending;

  assert.equal(addIn.calls.requests.length, 2);
  assert.equal(
    onlyNotification(addIn.calls).message,
    'Eins: Job Manager did not answer in time.\nSent: 1 of 2 mails.',
  );
});

test('Unreadable mail is reported and the others are sent', async () => {
  const addIn = loadAddIn({ unreadable: [1] });

  await addIn.clickMenu({ messages: [mail(1, 'Eins'), mail(2, 'Zwei')] });

  assert.equal(addIn.calls.requests.length, 1);
  assert.equal(
    onlyNotification(addIn.calls).message,
    'Eins: Thunderbird could not read the mail. The message was not found.\n'
      + 'Sent: 1 of 2 mails.',
  );
});

test('Empty selection sends nothing and asks for a mail', async () => {
  const addIn = loadAddIn({ pages: { 'tab 3': { id: null, messages: [] } } });

  await addIn.clickDisplayAction(3);

  assert.equal(addIn.calls.requests.length, 0);
  assert.deepEqual(onlyNotification(addIn.calls), {
    title: 'No mail selected',
    message: 'Select a mail first.',
  });
});

test('Unexpected failure is shown instead of lost', async () => {
  const addIn = loadAddIn({ identities: new Error('Accounts are locked.') });

  await addIn.clickMenu({ messages: [mail(1, 'Eins')] });

  assert.equal(addIn.calls.requests.length, 0);
  assert.deepEqual(onlyNotification(addIn.calls), {
    title: 'Job Manager did not get the mail',
    message: 'Accounts are locked.',
  });
});
