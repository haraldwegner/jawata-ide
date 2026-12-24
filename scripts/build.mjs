// Composes the app: guards, the two VSIX unpacked into plugins/, the rival list, then Theia's build. Browser target only.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const target = process.env.THEIA_TARGET ?? 'browser';
if (target !== 'browser') {
  console.log(`THEIA_TARGET=${target} is not supported: this build makes the browser target only (a browser-possible build is requirement R9, which is open)`);
  process.exit(1);
}

const root = process.cwd();
const theia = join(root, 'node_modules', '.bin', 'theia');

function run(step, command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', env: process.env });
  if (result.error) {
    console.log(`STEP ${step} FAIL: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.log(`STEP ${step} FAIL: exit ${result.status}`);
    process.exit(result.status ?? 1);
  }
  console.log(`STEP ${step} ok`);
}

run(1, process.execPath, [join(root, 'scripts', 'guards.mjs')]);
run(2, process.execPath, [join(root, 'scripts', 'unpack-vsix.mjs')]);
run(3, process.execPath, [join(root, 'scripts', 'rivals.mjs')]);
run(4, theia, ['rebuild:browser']);
run(4, theia, ['build', '--mode', 'development']);
process.exit(0);
