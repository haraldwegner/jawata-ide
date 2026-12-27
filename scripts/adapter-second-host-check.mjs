// The adapter second-host window check (the window row s10p-adapter-second-host): runs the jawata-chat extension-host conformance suite
// (packages/vscode/out/test/host-conformance.test.js in /tmp/28l-chat-merge) inside the built app as a second host. A throwaway extension
// under /tmp/28l-adapter-second-host runs the suite with mocha and writes its pass count and first failing title to a result file; this
// driver reads that file and prints one READ line. The app loads a COPY of the plugins folder with the throwaway extension in it, so the
// shipped plugins folder is only read. Exit 0 on ok, 1 on FAIL, 2 when the check could not run. Written and syntax-checked, NOT run.
//
// Copied from: java-maven-check.mjs (the copy of the plugins folder and the --plugins= argument through launchArgumentsWithPlugins,
// lines 18-31 and 181); window-reads.mjs (electronLaunchArguments, lines 148-151); the start and stop of an app as java-real-check.mjs
// (spawn with the ux launch environment, stopApp, removeRunFolders).
import { spawn } from 'node:child_process';
import { closeSync, cpSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { throwawayExtensionFiles, resultFileReading, adapterLine } from './adapter-second-host-reads.mjs';
import { launchArgumentsWithPlugins } from './java-maven-reads.mjs';
import { uxLaunchEnvironment } from './ux-reads.mjs';
import { assertNoRealAgent, makeStandInPath } from './agent-path.mjs';
import { makeRunFolders, removeRunFolders, stopApp } from './window-profile.mjs';
import { electronLaunchArguments } from './window-reads.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');
const PLUGINS_SOURCE = join(ROOT, 'plugins');
const WORK = '/tmp/28l-adapter-second-host';
const COPY_DIR = join(WORK, 'plugin-copy');
const EXTENSION_FOLDER = 'jawata-adapter-second-host';
const RESULT = join(WORK, 'result.json');
const CHAT_SOURCE = process.env.JAWATA_CHAT_SOURCE || '/tmp/28l-chat-merge';
const SUITE = join(CHAT_SOURCE, 'packages', 'vscode', 'out', 'test', 'host-conformance.test.js');
const MOCHA = join(CHAT_SOURCE, 'node_modules', 'mocha');
const DEBUG_PORT = 9349;
// The longest the result file may take to appear: the suite runs inside the app (limit 120000 ms).
const WAIT = { resultMs: 120000, pollMs: 500 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Writes the throwaway extension into the copy's folder: its package.json and extension.js. */
function writeExtension() {
  const dir = join(COPY_DIR, EXTENSION_FOLDER);
  mkdirSync(dir, { recursive: true });
  const { packageJson, extensionJs } = throwawayExtensionFiles({ suitePath: SUITE, mochaPath: MOCHA, resultPath: RESULT });
  writeFileSync(join(dir, 'package.json'), packageJson);
  writeFileSync(join(dir, 'extension.js'), extensionJs);
}

/** The exit code of the check and its READ line: 0 on the ok line, 1 on a FAIL line. */
async function main() {
  if (!existsSync(ELECTRON)) {
    console.log(`READ adapter-second-host: FAIL no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }
  if (!existsSync(SUITE) || !existsSync(MOCHA)) {
    console.log(`READ adapter-second-host: FAIL the suite or mocha is missing (${SUITE}, ${MOCHA})`);
    return 2;
  }
  rmSync(WORK, { recursive: true, force: true });
  mkdirSync(WORK, { recursive: true });
  cpSync(PLUGINS_SOURCE, COPY_DIR, { recursive: true });
  writeExtension();

  const folders = makeRunFolders('/tmp');
  const standIn = makeStandInPath(folders.home);
  let child = null;
  let ended = null;
  let logFd = null;
  let code = 2;
  try {
    assertNoRealAgent(standIn, standIn);
    const env = uxLaunchEnvironment(process.env, { home: folders.home, standIn });
    const args = launchArgumentsWithPlugins(electronLaunchArguments(ROOT, DEBUG_PORT, folders.profile), COPY_DIR);
    logFd = openSync(join(WORK, 'app.log'), 'w');
    child = spawn(ELECTRON, args, { cwd: ROOT, stdio: ['ignore', logFd, logFd], env });
    closeSync(logFd);
    logFd = null;
    child.on('exit', (exitCode, signal) => { ended = { code: exitCode, signal }; });

    const until = Date.now() + WAIT.resultMs;
    while (!existsSync(RESULT) && ended === null && Date.now() < until) await sleep(WAIT.pollMs);
    if (!existsSync(RESULT)) {
      const why = ended === null ? `no result file within ${WAIT.resultMs} ms` : `the app ended before the suite reported (exit ${ended.code})`;
      console.log(`READ adapter-second-host: FAIL ${why}`);
      code = 1;
    } else {
      const reading = resultFileReading(readFileSync(RESULT, 'utf8'));
      const line = adapterLine(reading);
      console.log(line);
      code = line.startsWith('READ adapter-second-host: ok') ? 0 : 1;
    }
  } catch (error) {
    console.log(`READ adapter-second-host: FAIL could not run: ${error.message}`);
    code = 2;
  } finally {
    if (child !== null) await stopApp(child, () => ended !== null);
    removeRunFolders(folders);
  }
  return code;
}

process.exitCode = await main();
