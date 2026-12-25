import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BREAKS = ['hash', 'jawata', 'agpl', 'ai', 'ai-core', 'ai-workspace', 'ai-srcgen'];
const brk = process.argv[2];

if (!BREAKS.includes(brk)) {
  console.log(`planting failed: unknown break "${brk}" (use ${BREAKS.join(', ')})`);
  process.exit(1);
}
if (!existsSync(join(root, 'scripts', 'guards.mjs'))) {
  console.log('planting failed: scripts/guards.mjs is absent, so the guards cannot be run');
  process.exit(1);
}

const hashFile = join(root, 'vsix-hashes.json');
const pkgFile = join(root, 'package.json');

const plant = {
  hash() {
    const original = readFileSync(hashFile, 'utf8');
    const data = JSON.parse(original);
    const entry = Object.values(data.vsix)[0];
    entry.sha256 = (entry.sha256[0] === '0' ? '1' : '0') + entry.sha256.slice(1);
    writeFileSync(hashFile, JSON.stringify(data, null, 2) + '\n');
    return () => writeFileSync(hashFile, original);
  },
  jawata() {
    const original = readFileSync(pkgFile, 'utf8');
    const data = JSON.parse(original);
    data.dependencies = { ...data.dependencies, '@jawata/planted': '0.0.0' };
    writeFileSync(pkgFile, JSON.stringify(data, null, 2) + '\n');
    return () => writeFileSync(pkgFile, original);
  },
  agpl() {
    const dir = join(root, 'node_modules', 'planted-agpl');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'planted-agpl', version: '0.0.0', license: 'AGPL-3.0-only' }, null, 2) + '\n');
    return () => rmSync(dir, { recursive: true, force: true });
  },
  ai() {
    const dir = join(root, 'node_modules', '@theia', 'ai-planted-extra');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: '@theia/ai-planted-extra', version: '0.0.0', license: 'EPL-2.0' }, null, 2) + '\n');
    return () => rmSync(dir, { recursive: true, force: true });
  },
  'ai-core'() {
    const dir = join(root, 'node_modules', '@theia', 'ai-core');
    const dirExisted = existsSync(dir);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: '@theia/ai-core', version: '0.0.0', license: 'EPL-2.0' }, null, 2) + '\n');
    return () => (dirExisted ? rmSync(join(dir, 'package.json'), { force: true }) : rmSync(dir, { recursive: true, force: true }));
  },
  'ai-workspace'() {
    const file = join(root, 'packages', 'plugin-ext', 'package.json');
    const original = readFileSync(file, 'utf8');
    const data = JSON.parse(original);
    data.dependencies = { ...data.dependencies, '@theia/ai-core': '1.78.1' };
    writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
    return () => writeFileSync(file, original);
  },
  'ai-srcgen'() {
    const top = join(root, 'src-gen');
    const dir = join(top, 'frontend');
    const file = join(dir, 'index.js');
    const createdTop = !existsSync(top);
    const createdDir = !existsSync(dir);
    const existed = existsSync(file);
    const original = existed ? readFileSync(file, 'utf8') : null;
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, "import('@theia/ai-core/x');\n");
    return () => {
      if (existed) writeFileSync(file, original);
      else rmSync(file, { force: true });
      if (createdDir) rmSync(dir, { recursive: true, force: true });
      if (createdTop) rmSync(top, { recursive: true, force: true });
    };
  },
};

const runGuards = () => spawnSync(process.execPath, [join(root, 'scripts', 'guards.mjs')], { cwd: root, encoding: 'utf8', env: process.env });

let restore;
try {
  restore = plant[brk]();
} catch (e) {
  console.log(`planting failed: ${e.message}`);
  process.exit(1);
}

let redHeld = false;
let redOut = '';
try {
  const red = runGuards();
  redOut = red.stdout + red.stderr;
  const guard = brk.split('-')[0];
  redHeld = red.status === 1 && redOut.includes(`GUARD ${guard}: FAIL`);
} catch (e) {
  redOut = e.message;
} finally {
  try {
    restore();
  } catch (e) {
    console.log(`planting failed: restore: ${e.message}`);
    process.exit(1);
  }
}

if (!redHeld) {
  console.log(`guards not red for ${brk}: ${redOut}`);
  process.exit(1);
}
console.log(`RED ${brk}`);

const green = runGuards();
if (green.status !== 0) {
  console.log(`guards not green after restore (exit ${green.status}): ${green.stdout}${green.stderr}`);
  process.exit(1);
}
console.log(`GREEN ${brk}`);
process.exit(0);
