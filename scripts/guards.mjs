import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const pkg = readJson(join(root, 'package.json'));
const lockPath = join(root, 'package-lock.json');
const lock = existsSync(lockPath) ? readJson(lockPath) : { packages: {} };
const lockKeys = Object.keys(lock.packages || {}).filter(k => k !== '');
const nm = join(root, 'node_modules');
const FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];

// hash: the two VSIX files found through JAWATA_VSIX_DIR must match the published sha-256 values.
const hashFails = [];
const vsixDir = process.env.JAWATA_VSIX_DIR;
if (!vsixDir) {
  hashFails.push('JAWATA_VSIX_DIR is not set');
} else {
  const hashes = readJson(join(root, 'vsix-hashes.json'));
  for (const [name, entry] of Object.entries(hashes.vsix)) {
    const file = join(vsixDir, entry.file);
    if (!existsSync(file)) { hashFails.push(`${name}: ${entry.file} is missing`); continue; }
    const actual = createHash('sha256').update(readFileSync(file)).digest('hex');
    if (actual !== entry.sha256) hashFails.push(`${name}: expected ${entry.sha256.slice(0, 8)}, actual ${actual.slice(0, 8)}`);
  }
}

// jawata: no dependency on a @jawata/* package, in the manifest, in node_modules or in the lock.
const jawataFails = [];
for (const field of FIELDS) {
  for (const name of Object.keys(pkg[field] || {})) {
    if (name.startsWith('@jawata/')) jawataFails.push(`${field} names ${name}`);
  }
}
if (existsSync(join(nm, '@jawata'))) jawataFails.push('node_modules/@jawata exists');
for (const k of lockKeys) {
  if (k.startsWith('node_modules/@jawata/')) jawataFails.push(`package-lock names ${k}`);
}

// agpl: no installed package under an AGPL or Affero licence, in the lock or in node_modules.
const agplFails = [];
const licenseOf = (p) => {
  if (typeof p.license === 'string') return p.license;
  if (p.license && typeof p.license.type === 'string') return p.license.type;
  if (Array.isArray(p.licenses)) return p.licenses.map(l => (typeof l === 'string' ? l : (l.type ?? ''))).join(' ');
  return '';
};
const checkLicense = (label, dir) => {
  const p = join(dir, 'package.json');
  if (!existsSync(p)) return;
  if (/AGPL|Affero/i.test(licenseOf(readJson(p)))) agplFails.push(label);
};
for (const k of lockKeys) checkLicense(k, join(root, k));
if (existsSync(nm)) {
  for (const e of readdirSync(nm)) {
    if (e.startsWith('.')) continue;
    const full = join(nm, e);
    if (!statSync(full).isDirectory()) continue;
    if (e.startsWith('@')) {
      for (const s of readdirSync(full)) checkLicense(`node_modules/${e}/${s}`, join(full, s));
    } else {
      checkLicense(`node_modules/${e}`, full);
    }
  }
}

// ai: an allowlist of exactly three names. ai-core, ai-core-ui and ai-mcp come in through @theia/plugin-ext
// (measurement 28l-m0-1), so they cannot be left out. The list is a stopgap: changing it is the person's
// decision, and it is not a change to the plan's exit made here.
const AI_ALLOW = ['ai-core', 'ai-core-ui', 'ai-mcp'];
const aiFails = [];
const theia = join(nm, '@theia');
if (existsSync(theia)) {
  for (const e of readdirSync(theia)) {
    if (e.startsWith('ai-') && !AI_ALLOW.includes(e)) aiFails.push(`node_modules/@theia/${e}`);
  }
}
const aiNotAllowed = (name) => name.startsWith('@theia/ai-') && !AI_ALLOW.includes(name.slice('@theia/'.length));
for (const field of FIELDS) {
  for (const name of Object.keys(pkg[field] || {})) {
    if (aiNotAllowed(name)) aiFails.push(`${field} names ${name}`);
  }
}
for (const k of lockKeys) {
  const name = k.slice(k.lastIndexOf('node_modules/') + 'node_modules/'.length);
  if (aiNotAllowed(name)) aiFails.push(`package-lock names ${k}`);
}

const checks = [['hash', hashFails], ['jawata', jawataFails], ['agpl', agplFails], ['ai', aiFails]];
let anyFail = false;
for (const [name, fails] of checks) {
  if (fails.length) {
    anyFail = true;
    console.log(`GUARD ${name}: FAIL ${[...new Set(fails)].join('; ')}`);
  } else {
    console.log(`GUARD ${name}: ok`);
  }
}
process.exit(anyFail ? 1 : 0);
