// Must match AppOptions.DefaultPort in the desktop app.
const APP_URL = 'http://127.0.0.1:47811';
const MENU_ID = 'send-to-job-manager';
const ANSWER_TIMEOUT_MS = 100_000;
const SHOWN_LINES = 5;
const MAX_FILE_NAME_LENGTH = 100;

// Thunderbird keeps the entry across restarts. It drops the entry when the
// version of the add-in changes, which also fires onInstalled.
messenger.runtime.onInstalled.addListener(() => {
  messenger.menus.create({
    id: MENU_ID,
    title: 'Send to Job Manager',
    contexts: ['message_list'],
  });
});

messenger.menus.onClicked.addListener((info) => {
  if (info.menuItemId === MENU_ID && info.selectedMessages) {
    return sendSelection(() => info.selectedMessages);
  }
});

messenger.messageDisplayAction.onClicked.addListener((tab) =>
  sendSelection(() => messenger.messageDisplay.getDisplayedMessages(tab.id)),
);

async function sendSelection(firstPage) {
  try {
    await send(await allMessages(await firstPage()));
  } catch (error) {
    console.error('Send to Job Manager failed.', error);
    const reason = String(error?.message ?? error);
    await notify('Job Manager did not get the mail', reason);
  }
}

async function allMessages(page) {
  const messages = [...page.messages];
  let listId = page.id;
  while (listId) {
    const next = await messenger.messages.continueList(listId);
    messages.push(...next.messages);
    listId = next.id;
  }
  return messages;
}

async function send(messages) {
  if (messages.length === 0) {
    await notify('No mail selected', 'Select a mail first.');
    return;
  }
  const ownAddresses = await readOwnAddresses();
  const summary = { sent: 0, failed: [], notSent: [] };
  for (const [index, message] of messages.entries()) {
    const outcome = await sendOne(message, ownAddresses);
    if (outcome.notRunning) {
      summary.notSent.push(...messages.slice(index).map(subjectOf));
      break;
    }
    if (outcome.failure) {
      summary.failed.push(`${subjectOf(message)}: ${outcome.failure}`);
    } else {
      summary.sent++;
    }
  }
  await reportFailures(summary, messages.length);
}

async function sendOne(message, ownAddresses) {
  let raw;
  try {
    raw = await messenger.messages.getRaw(message.id, { data_format: 'File' });
  } catch (error) {
    return { failure: `Thunderbird could not read the mail. ${error.message}` };
  }

  const headers = {
    'Content-Type': 'application/octet-stream',
    'X-File-Name': encodeURIComponent(fileNameFor(message.subject)),
    'X-Mail-Direction': directionOf(message, ownAddresses),
  };
  if (ownAddresses.length > 0) {
    headers['X-Own-Addresses'] = ownAddresses.join(',');
  }

  let response;
  try {
    response = await fetch(`${APP_URL}/api/mail-imports`, {
      method: 'POST',
      headers,
      body: raw,
      signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS),
    });
  } catch (error) {
    // A refused connection and every other network failure look the same to
    // an extension.
    return error.name === 'TimeoutError'
      ? { failure: 'Job Manager did not answer in time.' }
      : { notRunning: true };
  }
  if (response.ok) {
    return {};
  }
  const problem = await response.json().catch(() => null);
  return {
    failure: problem?.detail ?? problem?.title ?? `HTTP ${response.status}`,
  };
}

async function reportFailures(summary, total) {
  const handledSome = summary.sent > 0 || summary.failed.length > 0;
  const sent = `Sent: ${summary.sent} of ${total} ${mails(total)}.`;
  if (summary.notSent.length > 0 && !handledSome) {
    return notify(
      'Job Manager is not running',
      'Start Job Manager and try again.',
    );
  }
  if (summary.notSent.length > 0) {
    const failed = summary.failed.length === 0
      ? ''
      : `\nFailed:\n${shown(summary.failed)}`;
    return notify(
      'Job Manager does not answer',
      `${sent} Start Job Manager, then send these mails again:\n`
        + shown(summary.notSent)
        + failed,
    );
  }
  if (summary.failed.length > 0) {
    return notify(
      'Job Manager did not take some mails',
      `${shown(summary.failed)}\n${sent}`,
    );
  }
}

async function readOwnAddresses() {
  const identities = await messenger.identities.list();
  const addresses = identities
    .map((identity) => identity.email?.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(addresses)];
}

function directionOf(message, ownAddresses) {
  if (message.folder?.specialUse?.includes('sent')) {
    return 'outgoing';
  }
  const author = addressOf(message.author);
  return ownAddresses.includes(author) ? 'outgoing' : 'incoming';
}

// A mailbox as RFC 5322 writes it. Angle brackets inside a quoted name or a
// comment belong to the name: "Alex <work>" <alex@example.com>.
// messengerUtilities.parseMailboxString would need Thunderbird 137.
function addressOf(mailbox) {
  const text = mailbox ?? '';
  let bare = '';
  let quoted = false;
  let commentDepth = 0;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === '\\' && (quoted || commentDepth > 0)) {
      index++;
    } else if (commentDepth > 0) {
      commentDepth += { '(': 1, ')': -1 }[character] ?? 0;
    } else if (quoted) {
      quoted = character !== '"';
      bare += character;
    } else if (character === '(') {
      commentDepth = 1;
    } else if (character === '<') {
      const end = text.indexOf('>', index + 1);
      return text.slice(index + 1, end < 0 ? undefined : end)
        .trim()
        .toLowerCase();
    } else {
      quoted = character === '"';
      bare += character;
    }
  }
  return bare.trim().toLowerCase();
}

function subjectOf(message) {
  return message.subject || '(no subject)';
}

// The same rule as the Outlook add-in: characters that Windows refuses in a
// file name become an underscore.
function fileNameFor(subject) {
  const cleaned = (subject ?? '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .trim()
    .replace(/^\.+|\.+$/g, '');
  let name = '';
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  for (const { segment } of segmenter.segment(cleaned)) {
    if (name.length + segment.length > MAX_FILE_NAME_LENGTH) {
      break;
    }
    name += segment;
  }
  return `${name || 'mail'}.eml`;
}

function shown(lines) {
  const hidden = lines.length - SHOWN_LINES;
  const more = hidden > 0 ? `\n... and ${hidden} more ${mails(hidden)}.` : '';
  return lines.slice(0, SHOWN_LINES).join('\n') + more;
}

function mails(count) {
  return count === 1 ? 'mail' : 'mails';
}

function notify(title, message) {
  return messenger.notifications.create({
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title,
    message,
  });
}
