// Writes the theme texts of jawata-ultra as JavaScript strings, from the four theme files of JetBrains New Dark.
// Run as: node scripts/theme-data.mjs <folder of the four theme files>. The name line of the main file is renamed to jawata-ultra;
// nothing else is changed. On a missing folder or file, or a name line that is not found exactly once, it writes nothing and exits 1.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const OUT = join(ROOT, 'packages', 'jawata-ide-theme', 'src', 'browser', 'jawata-ultra-data.js');
const MAIN = 'JetBrains New Dark-color-theme.json';
const OTHERS = ['dark_modern', 'dark_plus', 'dark_vs'];
const NAME_LINE = '\t"name": "JetBrains New Dark",';
const RENAMED_LINE = '\t"name": "jawata-ultra",';

function fail(message) {
  console.error(`theme-data: ${message}`);
  process.exit(1);
}

const folder = process.argv[2];
if (!folder || !existsSync(folder)) fail(`no folder ${folder ?? '(none given)'}`);
const files = [MAIN, ...OTHERS.map((name) => `${name}.json`)];
for (const file of files) {
  if (!existsSync(join(folder, file))) fail(`missing ${join(folder, file)}`);
}

const mainText = readFileSync(join(folder, MAIN), 'utf8');
const hits = mainText.split(NAME_LINE).length - 1;
if (hits !== 1) fail(`the name line was found ${hits} times in ${MAIN}, expected exactly once`);
const texts = {
  main: mainText.replace(NAME_LINE, RENAMED_LINE),
};
for (const name of OTHERS) {
  texts[name] = readFileSync(join(folder, `${name}.json`), 'utf8');
}

const body = ['main', ...OTHERS].map((name) => `export const ${name} = ${JSON.stringify(texts[name])};`).join('\n');
writeFileSync(OUT, `${body}\n`);
console.log(`theme-data: wrote ${OUT}`);
