// S9 merge M2, no window: reads the window icon FROM THE BUILT APP (src-gen/backend/electron-main.js, written by the row `build`) and
// prints one line per reading: `READ icon: ok`, or `READ icon: FAIL <failure>` for each failure. Exit 1 on any failure. Starts no window
// and builds nothing; the decision is iconFailures in icon-reads.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { iconFailures } from './icon-reads.mjs';

const projectPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const electronMain = path.join(projectPath, 'src-gen', 'backend', 'electron-main.js');

if (!fs.existsSync(electronMain)) {
  console.log('READ icon: FAIL src-gen/backend/electron-main.js not found, run the row build first');
  process.exit(1);
}

const failures = iconFailures({
  electronMainText: fs.readFileSync(electronMain, 'utf8'),
  projectPath,
  fileExists: (p) => fs.existsSync(p),
  firstBytes: (p) => [...fs.readFileSync(p).subarray(0, 8)],
});

if (failures.length === 0) {
  console.log('READ icon: ok');
  process.exit(0);
}
for (const failure of failures) {
  console.log(`READ icon: FAIL ${failure}`);
}
process.exit(1);
