// The update-offer window check (the window row `update-check`): serves a stand-in version file on 127.0.0.1 (one version newer than the
// app's 0.0.0), starts the built app twice, once with answer 0 (Update) and once with answer 1 (Later), reads the trace file each run wrote,
// and prints one READ line per point, exit 1 on any FAIL, 2 when the app could not start, else 0.
// Written and syntax-checked, NOT run: the test manager runs it under the window lock.
//
// Nothing is downloaded and no real page is opened. With answer 0 the product asks the operating system to open the stand-in url; the stand-in
// PATH folder has no xdg-open, so that open fails harmlessly after the `open` line was written to the trace file. The real address is never read.
//
// GUESSES, to be confirmed on the first run:
//  - the debug port is 9348 (java-check.mjs uses 9347), so the two checks do not clash when run one after the other.
//  - the app starts with no folder argument: the window opens its default workspace.
//  - the offer is made at start without waiting for the network (the product's JawataUpdateContribution), so the dialog line comes within 60 s.
//  - the Update answer is followed by the open line within 15 s of the dialog line.
//  - the trace and log files of the two runs are kept under /tmp/28l-update-check after the check ends (the trace files are the evidence).
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { machinePlatformKey } from '../update/update-check.mjs';
import { chosenReading, dialogReading, laterReading, traceLines, updateEnvironment, versionFileFor } from './update-reads.mjs';
import { commentsLaunchArguments } from './comments-reads.mjs';
import { uxLaunchEnvironment } from './ux-reads.mjs';
import { assertNoRealAgent, makeStandInPath } from './agent-path.mjs';
import { makeRunFolders, removeRunFolders, stopApp } from './window-profile.mjs';

const SHOTS = '/tmp/28l-update-check';
const DEBUG_PORT = 9348;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');
const WAIT = { debugPortMs: 120000, dialogMs: 60000, openMs: 15000, laterMs: 15000, settleMs: 500 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function jsonVersionAnswers() {
  try {
    return (await fetch(`${DEBUG_URL}/json/version`)).ok;
  } catch {
    return false;
  }
}

/** The text of the trace file, or the empty text while the app has not written it yet. */
function readTrace(trace) {
  try {
    return readFileSync(trace, 'utf8');
  } catch {
    return '';
  }
}

const hasLinePrefix = (text, prefix) => traceLines(text).some((line) => line.startsWith(prefix));

/** Polls check every 500 ms until it answers true, the time runs out, or the app has ended; answers the last check. */
async function waitUntil(check, ms, hasEnded) {
  const until = Date.now() + ms;
  while (!check()) {
    if (hasEnded() || Date.now() > until) return check();
    await sleep(500);
  }
  return true;
}

/**
 * Runs the app once with the given answer: a fresh HOME and profile under /tmp, the three variables of updateEnvironment,
 * the trace file removed before the start. Answers the trace text and whether the app started; stops the app and removes its folders in a finally.
 */
async function runOffer({ answer, address }) {
  const trace = join(SHOTS, `trace-${answer}.txt`);
  rmSync(trace, { force: true });
  const folders = makeRunFolders('/tmp');
  let child = null;
  let ended = null;
  let logFd = null;
  const hasEnded = () => ended !== null;
  try {
    const standIn = makeStandInPath(folders.home);
    assertNoRealAgent(standIn, standIn);
    const env = { ...uxLaunchEnvironment(process.env, { home: folders.home, standIn }), ...updateEnvironment({ address, trace, answer }) };
    logFd = openSync(join(SHOTS, `update-app-${answer}.log`), 'w');
    child = spawn(ELECTRON, commentsLaunchArguments(ROOT, DEBUG_PORT, folders.profile), { cwd: ROOT, stdio: ['ignore', logFd, logFd], env });
    closeSync(logFd);
    logFd = null;
    child.on('exit', (code, signal) => { ended = { code, signal }; });
    const debugUntil = Date.now() + WAIT.debugPortMs;
    while (!hasEnded() && !(await jsonVersionAnswers())) {
      if (Date.now() > debugUntil) throw new Error(`timed out waiting for ${DEBUG_URL}/json/version`);
      await sleep(WAIT.settleMs);
    }
    if (hasEnded()) return { started: false, traceText: '' };
    await waitUntil(() => hasLinePrefix(readTrace(trace), 'dialog '), WAIT.dialogMs, hasEnded);
    if (answer === 0) {
      await waitUntil(() => hasLinePrefix(readTrace(trace), 'open '), WAIT.openMs, hasEnded);
    } else {
      await sleep(WAIT.laterMs);
    }
    return { started: true, traceText: readTrace(trace) };
  } finally {
    if (logFd !== null) closeSync(logFd);
    if (child !== null) await stopApp(child, hasEnded);
    removeRunFolders(folders);
  }
}

/** One READ line; a reading that cannot be made is a FAIL line, not a stop, so the other lines still print. */
function readLine(name, reading) {
  try {
    return reading();
  } catch (error) {
    return `READ ${name}: FAIL could not read: ${error.message}`;
  }
}

async function main() {
  if (!existsSync(ELECTRON)) {
    console.log(`update check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }
  const platformKey = machinePlatformKey();
  if (platformKey === null) {
    console.log('update check: this machine has no version-file key, so the stand-in cannot be made');
    return 2;
  }
  mkdirSync(SHOTS, { recursive: true });

  const server = createServer((request, response) => {
    if (request.url === '/version.json') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(versionFileFor({ platformKey, url: downloadUrl, version: '99.0.0' }));
    } else if (request.url === '/stand-in-download') {
      response.writeHead(200, { 'content-type': 'text/plain' });
      response.end('stand-in download: nothing is downloaded\n');
    } else {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const address = `http://127.0.0.1:${port}/version.json`;
  const downloadUrl = `http://127.0.0.1:${port}/stand-in-download`;

  try {
    let chosen;
    let later;
    try {
      chosen = await runOffer({ answer: 0, address });
      if (!chosen.started) {
        console.log('update check: the app did not start with answer 0; see update-app-0.log');
        return 2;
      }
      later = await runOffer({ answer: 1, address });
      if (!later.started) {
        console.log('update check: the app did not start with answer 1; see update-app-1.log');
        return 2;
      }
    } catch (error) {
      console.log(`update check: could not start the app: ${error.message}`);
      return 2;
    }
    const lines = [
      readLine('update-offer-dialog', () => dialogReading({ traceText: chosen.traceText })),
      readLine('update-offer-chosen', () => chosenReading({ traceText: chosen.traceText, expectedUrl: downloadUrl })),
      readLine('update-offer-later', () => laterReading({ traceText: later.traceText })),
    ];
    for (const line of lines) console.log(line);
    return lines.some((line) => line.includes(': FAIL ')) ? 1 : 0;
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

process.exitCode = await main();
