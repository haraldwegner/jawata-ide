// Writes the default of the setting jawataJava.rivalExtensions from the unpacked jawata-java manifest to generated/rival-extensions.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SETTING = 'jawataJava.rivalExtensions';
const root = process.cwd();
const manifestPath = join(root, 'plugins', 'jawata-java', 'extension', 'package.json');

function fail(detail) {
  console.log(`RIVALS FAIL ${detail}`);
  process.exit(1);
}

let manifest;
try {
  manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
} catch (err) {
  fail(`cannot read plugins/jawata-java/extension/package.json: ${err.message}`);
}

const configuration = manifest?.contributes?.configuration;
const blocks = Array.isArray(configuration) ? configuration : configuration ? [configuration] : [];
let setting;
for (const block of blocks) {
  if (block?.properties && Object.prototype.hasOwnProperty.call(block.properties, SETTING)) {
    setting = block.properties[SETTING];
  }
}
if (!setting) fail(`no setting ${SETTING} in contributes.configuration`);
const value = setting.default;
if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
  fail(`the default of ${SETTING} is not an array of strings`);
}

mkdirSync(join(root, 'generated'), { recursive: true });
writeFileSync(join(root, 'generated', 'rival-extensions.json'), JSON.stringify(value, null, 2) + '\n');
console.log(`RIVALS ok: ${value.length} entries`);
process.exit(0);
