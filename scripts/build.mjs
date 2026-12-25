// Composes the app: guards, the two VSIX unpacked into plugins/, the rival list, then Theia's build. Desktop (electron) app only.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';

// The target check runs first, before any step: a refused target stops the build with its code.
const targetCheck = spawnSync(process.execPath, [join(process.cwd(), 'scripts', 'target.mjs')], { stdio: 'inherit', env: process.env });
if (targetCheck.status !== 0) {
  process.exit(targetCheck.status ?? 1);
}

const root = process.cwd();
const theia = join(root, 'node_modules', '.bin', 'theia');

function run(step, command, args, env = process.env) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', env });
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
// Step 4 rebuilds the native modules for Electron. Theia's own CI does it with clang on Linux (its step "Use Clang on Linux" in
// .github/workflows/ci-cd.yml at v1.78.1): GCC before 13 (ubuntu-22.04 ships 11 and 12) cannot compile the V8 headers of Electron 44.
// CC and CXX are set only when the caller has not set them, so a value given from outside (a planted break) still reaches the build.
// HOME goes under /tmp on every system: @electron/rebuild keeps the Electron headers under os.homedir()/.electron-gyp (lib/constants.js:3).
const rebuildHome = '/tmp/28l-ide-home';
mkdirSync(rebuildHome, { recursive: true });
const rebuildEnv = { ...process.env, HOME: rebuildHome };
if (process.platform === 'linux') {
  if (!rebuildEnv.CC) {
    rebuildEnv.CC = '/usr/bin/clang-23';
  }
  if (!rebuildEnv.CXX) {
    rebuildEnv.CXX = '/usr/bin/clang++-23';
  }
}
run(4, theia, ['rebuild:electron'], rebuildEnv);
run(4, theia, ['build', '--mode', 'development']);
process.exit(0);
