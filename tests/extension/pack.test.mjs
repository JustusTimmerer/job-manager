import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
);
const extensionFolder = path.join(root, 'extension');
const packScript = path.join(root, 'firefox', 'pack.mjs');
const chromeManifest = JSON.parse(
  fs.readFileSync(path.join(extensionFolder, 'manifest.json'), 'utf8'),
);
const firefoxVersion = fs.readFileSync(path.join(root, 'firefox', 'VERSION'), 'utf8').trim();
const xpiName = `send-to-job-manager-firefox-${firefoxVersion}.xpi`;

function pack(outFolder) {
  execFileSync(process.execPath, [packScript, outFolder], { stdio: 'pipe' });
  return fs.readFileSync(path.join(outFolder, xpiName));
}

function temporaryFolder(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'jm-pack-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  return folder;
}

// The central directory and the local header of each entry of a zip file.
function zipHeaders(archive) {
  const end = archive.length - 22;
  assert.equal(archive.readUInt32LE(end), 0x06054b50, 'no end of directory');
  const count = archive.readUInt16LE(end + 10);
  let central = archive.readUInt32LE(end + 16);
  const headers = [];
  for (let index = 0; index < count; index++) {
    assert.equal(archive.readUInt32LE(central), 0x02014b50);
    const nameLength = archive.readUInt16LE(central + 28);
    const local = archive.readUInt32LE(central + 42);
    assert.equal(archive.readUInt32LE(local), 0x04034b50);
    headers.push({
      name: archive.toString('utf8', central + 46, central + 46 + nameLength),
      central,
      local,
    });
    central +=
      46 +
      nameLength +
      archive.readUInt16LE(central + 30) +
      archive.readUInt16LE(central + 32);
  }
  return headers;
}

function unzip(archive) {
  const entries = new Map();
  for (const { name, central, local } of zipHeaders(archive)) {
    const method = archive.readUInt16LE(central + 10);
    const crc = archive.readUInt32LE(central + 16);
    const packedSize = archive.readUInt32LE(central + 20);
    const start =
      local +
      30 +
      archive.readUInt16LE(local + 26) +
      archive.readUInt16LE(local + 28);
    const packed = archive.subarray(start, start + packedSize);
    const data = method === 8 ? zlib.inflateRawSync(packed) : packed;
    assert.equal(zlib.crc32(data), crc, `checksum of ${name}`);
    entries.set(name, data);
  }
  return entries;
}

// The time and the date of each entry, in the form of MS-DOS.
function timeStamps(archive) {
  return zipHeaders(archive).map(({ name, central, local }) => ({
    name,
    central: [
      archive.readUInt16LE(central + 12),
      archive.readUInt16LE(central + 14),
    ],
    local: [archive.readUInt16LE(local + 10), archive.readUInt16LE(local + 12)],
  }));
}

function filesOf(folder, prefix = '') {
  return fs
    .readdirSync(folder, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory()
        ? filesOf(path.join(folder, entry.name), `${prefix}${entry.name}/`)
        : [`${prefix}${entry.name}`],
    );
}

function firefoxManifestOf(entries) {
  return JSON.parse(entries.get('manifest.json').toString('utf8'));
}

function withoutBrowserKeys(manifest) {
  const {
    version: _version,
    background: _background,
    browser_specific_settings: _settings,
    ...shared
  } = manifest;
  return shared;
}

test('Chrome manifest runs background.js as a service worker', () => {
  assert.deepEqual(chromeManifest.background, {
    service_worker: 'background.js',
  });
  assert.equal(chromeManifest.browser_specific_settings, undefined);
});

test('Firefox manifest loads the namespace before background.js', (t) => {
  const manifest = firefoxManifestOf(unzip(pack(temporaryFolder(t))));

  assert.deepEqual(manifest.background, {
    scripts: ['namespace.js', 'background.js'],
  });
});

test('Firefox manifest names the add-on id, release and data use', (t) => {
  const manifest = firefoxManifestOf(unzip(pack(temporaryFolder(t))));

  assert.deepEqual(manifest.browser_specific_settings, {
    gecko: {
      id: '@send-to-job-manager',
      strict_min_version: '140.0',
      data_collection_permissions: {
        required: ['browsingActivity', 'websiteContent'],
      },
    },
  });
});

test('Firefox manifest asks only for the port of the app', (t) => {
  const manifest = firefoxManifestOf(unzip(pack(temporaryFolder(t))));

  assert.deepEqual(manifest.host_permissions, ['http://127.0.0.1:47811/*']);
});

test('Firefox manifest keeps the other keys of the Chrome manifest', (t) => {
  const manifest = firefoxManifestOf(unzip(pack(temporaryFolder(t))));

  assert.equal(manifest.version, firefoxVersion);
  assert.deepEqual(
    withoutBrowserKeys(manifest),
    withoutBrowserKeys(chromeManifest),
  );
});

test('a Firefox-only release uses its own version in the manifest and filename', (t) => {
  const checkout = temporaryFolder(t);
  const firefox = path.join(checkout, 'firefox');
  fs.mkdirSync(firefox);
  for (const file of ['pack.mjs', 'namespace.js']) {
    fs.copyFileSync(path.join(root, 'firefox', file), path.join(firefox, file));
  }
  fs.cpSync(extensionFolder, path.join(checkout, 'extension'), { recursive: true });
  const nextVersion = '1.23.45.6';
  fs.writeFileSync(path.join(firefox, 'VERSION'), nextVersion);

  execFileSync(process.execPath, [path.join(firefox, 'pack.mjs')]);
  const xpi = path.join(firefox, 'out', `send-to-job-manager-firefox-${nextVersion}.xpi`);
  assert.equal(firefoxManifestOf(unzip(fs.readFileSync(xpi))).version, nextVersion);
});

test('Firefox add-on holds the extension files unchanged', (t) => {
  const entries = unzip(pack(temporaryFolder(t)));
  const extensionFiles = filesOf(extensionFolder).filter(
    (name) => name !== 'manifest.json',
  );

  assert.deepEqual(
    [...entries.keys()].sort(),
    ['manifest.json', 'namespace.js', ...extensionFiles].sort(),
  );
  assert.deepEqual(entries.get('LICENSE'), fs.readFileSync(path.join(root, 'LICENSE')));
  for (const name of extensionFiles) {
    assert.deepEqual(
      entries.get(name),
      fs.readFileSync(path.join(extensionFolder, ...name.split('/'))),
      name,
    );
  }
  assert.deepEqual(
    entries.get('namespace.js'),
    fs.readFileSync(path.join(root, 'firefox', 'namespace.js')),
  );
});

test('Firefox add-on dates every file to 1980-01-01 00:00', (t) => {
  const archive = pack(temporaryFolder(t));
  const midnight = 0;
  const firstOfJanuary1980 = (1 << 5) | 1;

  const stamps = timeStamps(archive);

  assert.ok(stamps.length > 0);
  for (const { name, central, local } of stamps) {
    assert.deepEqual(central, [midnight, firstOfJanuary1980], name);
    assert.deepEqual(local, [midnight, firstOfJanuary1980], name);
  }
});

test('Firefox add-on is the same for two builds of the same files', (t) => {
  assert.deepEqual(pack(temporaryFolder(t)), pack(temporaryFolder(t)));
});

test('Firefox add-on goes to firefox/out without an argument', (t) => {
  const xpi = path.join(root, 'firefox', 'out', xpiName);
  fs.rmSync(xpi, { force: true });

  execFileSync(process.execPath, [packScript], {
    cwd: temporaryFolder(t),
    stdio: 'pipe',
  });

  assert.ok(fs.existsSync(xpi), `${xpi} is missing`);
});
