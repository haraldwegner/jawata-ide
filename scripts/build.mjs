// Composes the app: guards, the two VSIX unpacked into plugins/, the rival list, then Theia's build. Desktop (electron) app only.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

// The target check runs first, before any step: a refused target stops the build with its code.
const targetCheck = spawnSync(process.execPath, [join(process.cwd(), 'scripts', 'target.mjs')], { stdio: 'inherit', env: process.env });
if (targetCheck.status !== 0) {
  process.exit(targetCheck.status ?? 1);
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
run(4, theia, ['rebuild:electron']);
run(4, theia, ['build', '--mode', 'development']);
process.exit(0);
