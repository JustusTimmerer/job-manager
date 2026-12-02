// Builds the Firefox add-on from the extension folder, whose manifest.json is
// the Chrome manifest. Writes send-to-job-manager-firefox-<version>.xpi into
// firefox/out, or into the folder given as the first argument.
// Usage: node firefox/pack.mjs [<output folder>]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const here = path.dirname(fileURLToPath(import.meta.url));
const extensionFolder = path.join(here, '..', 'extension');
const outFolder = path.resolve(process.argv[2] ?? path.join(here, 'out'));
const namespaceScript = 'namespace.js';

// Firefox 140 is the first release with the built-in consent to data
// collection, which Mozilla requires of every new add-on. It is an ESR.
const firefoxSettings = {
  gecko: {
    id: '@send-to-job-manager',
    strict_min_version: '140.0',
    data_collection_permissions: {
      required: ['browsingActivity', 'websiteContent'],
    },
  },
};

// Firefox runs no service worker as background. It loads the scripts in
// order into one background page, so the namespace comes first.
function firefoxManifest(chromeManifest) {
  const manifest = {};
  for (const [key, value] of Object.entries(chromeManifest)) {
    if (key === 'background') {
      const { service_worker: worker, ...rest } = value;
      manifest.background = { ...rest, scripts: [namespaceScript, worker] };
    } else {
      manifest[key] = value;
    }
  }
  manifest.browser_specific_settings = firefoxSettings;
  return manifest;
}

// Zip entry names use a forward slash on every system.
function extensionFiles(folder, prefix = '') {
  return fs
    .readdirSync(folder, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((entry) => {
      const name = prefix + entry.name;
      const source = path.join(folder, entry.name);
      return entry.isDirectory()
        ? extensionFiles(source, `${name}/`)
        : [{ name, data: fs.readFileSync(source) }];
    });
}

// A fixed time stamp, the earliest that a zip file can hold, makes two
// builds of the same files equal.
const dosTime = 0;
const dosDate = (1 << 5) | 1;
const localHeader = 0x04034b50;
const centralHeader = 0x02014b50;
const directoryEnd = 0x06054b50;
const utf8Names = 0x0800;
const deflated = 8;
const zipVersion = 20;

function zip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of files) {
    const nameBytes = Buffer.from(name, 'utf8');
    const packed = zlib.deflateRawSync(data, { level: 9 });
    const crc = zlib.crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(localHeader, 0);
    local.writeUInt16LE(zipVersion, 4);
    local.writeUInt16LE(utf8Names, 6);
    local.writeUInt16LE(deflated, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(centralHeader, 0);
    central.writeUInt16LE(zipVersion, 4);
    central.writeUInt16LE(zipVersion, 6);
    central.writeUInt16LE(utf8Names, 8);
    central.writeUInt16LE(deflated, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, packed);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + packed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(directoryEnd, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

const chromeManifest = JSON.parse(
  fs.readFileSync(path.join(extensionFolder, 'manifest.json'), 'utf8'),
);
const manifest = firefoxManifest(chromeManifest);
manifest.version = fs.readFileSync(path.join(here, 'VERSION'), 'utf8').trim();
const files = [
  {
    name: 'manifest.json',
    data: Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`),
  },
  {
    name: namespaceScript,
    data: fs.readFileSync(path.join(here, namespaceScript)),
  },
  ...extensionFiles(extensionFolder).filter(
    (file) => file.name !== 'manifest.json',
  ),
];

fs.mkdirSync(outFolder, { recursive: true });
const xpi = path.join(
  outFolder,
  `send-to-job-manager-firefox-${manifest.version}.xpi`,
);
fs.writeFileSync(xpi, zip(files));
console.log(`Packed ${xpi}`);
