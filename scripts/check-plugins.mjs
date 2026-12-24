// Checks that plugins/ holds exactly the two extension folders, each with extension/package.json named as its folder.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const EXPECTED = ['jawata-chat', 'jawata-java'];
const root = process.cwd();
const dir = join(root, 'plugins');

function fail(detail) {
  console.log(`EXTENSIONS FAIL ${detail}`);
  process.exit(1);
}

if (!existsSync(dir)) fail('plugins/ does not exist');
const found = readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
for (const name of EXPECTED) if (!found.includes(name)) fail(`missing folder plugins/${name}`);
for (const name of found) if (!EXPECTED.includes(name)) fail(`extra folder plugins/${name}`);
for (const name of EXPECTED) {
  const manifest = join(dir, name, 'extension', 'package.json');
  if (!existsSync(manifest)) fail(`missing plugins/${name}/extension/package.json`);
  let parsed;
  try { parsed = JSON.parse(readFileSync(manifest, 'utf8')); } catch (err) { fail(`plugins/${name}/extension/package.json is not JSON: ${err.message}`); }
  if (parsed.name !== name) fail(`plugins/${name}/extension/package.json names "${parsed.name}", not "${name}"`);
}
console.log(`EXTENSIONS ok: ${EXPECTED.join(', ')}`);
process.exit(0);
