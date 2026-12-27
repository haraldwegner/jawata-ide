// The screens recorder (the window row screens-record-check): starts the built app with the stand-in studio serveStudio.mjs, which turns
// the studio's serve.json into the handoff files, opens the Screens view and clicks every tab. The calls are the names of the studio
// answers file, in its order. The driver writes the names it dispatched to the dispatched file and compares them with the calls the
// extension's recorder (JAWATA_SCREENS_RECORD) wrote into the answers file. Prints one READ line and one DIAG line. Stand-in agents only.
// The posting: each call is sent into the Screens frame as the webview's preload sends a message to its parent window, a window message
// { target, channel: 'onmessage', data: { type: 'call', id, name, args } } (the host's listener, webview.js:520 and :528; the id of the
// webview is on the frame element, webview.js:188). Only the calls with no argument are posted, from the list NO_ARGUMENT_CALLS, copied from
// packages/vscode/src/host/screensArgKeys.ts:10-70 (the names with an empty list). A call with arguments is printed NOT BUILT: its
// arguments come from the fixtures folder through the old replay's argsOf (packages/vscode/src/test-visual/screensReplay.ts), not yet read here.
// Calls are not replayed through the old scratch plugin, which is gone.
// Written and syntax-checked, NOT run: no window, no app, no build. The test manager runs it under the window lock.
//
// Usage: node scripts/screens-record-check.mjs [<serve.json path> [<answers file path> [<studio answers path> [<dispatched file path>]]]]
// Defaults: /tmp/c4-live/serve.json, /tmp/c4-live/ide/answers.json, /tmp/live-screens-answers.json, /tmp/c4-live/ide/dispatched.txt.
// The serve.json content is never printed.
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCREENS_VIEW_HEADER, SCREENS_VIEW_QUERY } from './screens-reads.mjs';
import { callEnvelopeId, callMessage, callNamesOf, compareExitCode, compareLine, dispatchComparison, recordSettings, serveReading } from './screens-record-reads.mjs';
import { frameHolding } from './wizard-reads.mjs';
import { uxLaunchEnvironment } from './ux-reads.mjs';
import { commentsLaunchArguments } from './comments-reads.mjs';
import { assertNoRealAgent, makeStandInPath } from './agent-path.mjs';
import { makeRunFolders, removeRunFolders, stopApp } from './window-profile.mjs';
import { pageChoice } from './window-reads.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');
const DEFAULT_SERVE_STUDIO = '/tmp/28l-chat-merge/packages/vscode/screens-proof/serveStudio.mjs';
const DIST = join(ROOT, 'plugins', 'jawata-chat', 'extension', 'dist');
const APP_LOG = '/tmp/28l-screens-record-app.log';
const DEBUG_PORT = 9347;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const DEFAULT_STUDIO_ANSWERS = '/tmp/live-screens-answers.json';
const DEFAULT_DISPATCHED = '/tmp/c4-live/ide/dispatched.txt';
// The calls whose parameter list is empty in screensArgKeys.ts (lines 10-70), so their arguments are [] and need no fixture.
const NO_ARGUMENT_CALLS = ['knowledgeStatus', 'resolutionStatus', 'fieldStatus', 'seatsView', 'conversationBrains', 'engineVersions', 'workflowView',
  'getDashboard', 'startAllRuntimes', 'stopAllRuntimes', 'reloadAllRuntimes', 'deleteAllProjects', 'permissionsView', 'redetectMcpClientPaths',
  'downloadOrUpdateJawata', 'getServicesInventory', 'cleanLogs', 'cleanWorkspaces', 'cleanGeneratedData', 'probeServices', 'deploySeats',
  'workspaceReadability', 'eclipseWorkspaces', 'editorUpdatePrompts', 'javaStatus', 'licenseStatus', 'languageVerticals', 'clangdCheck'];
const WAIT = { debugPortMs: 120000, shellMs: 120000, startMs: 3000, settleMs: 800, screensMs: 30000, pollMs: 500, loadMs: 8000, replayMs: 480000 };
const TAB_SELECTOR = 'button.tab';
const ACTIVE_CLASS = 'active';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function debugPortAnswers() {
  try {
    return (await fetch(`${DEBUG_URL}/json/version`)).ok;
  } catch {
    return false;
  }
}

/** The frame holding the Screens tab bar, searched every poll until the timeout; null when none holds it in time. */
async function waitForScreensFrame(page, timeoutMs) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const found = await frameHolding(page, 'nav.nav-tabs');
    if (found) return found;
    await sleep(WAIT.pollMs);
  }
  return null;
}

/** Clicks the Screens view's part header in the side bar; true when a part of that header text was found and clicked. */
async function clickScreensHeader(page) {
  return page.evaluate((header) => {
    const part = [...document.querySelectorAll('.theia-view-container-part-header')].find((e) => e.textContent.trim() === header);
    if (!part) return false;
    part.click();
    return true;
  }, SCREENS_VIEW_HEADER);
}

/** True when the active tab of the frame reads `name`. */
async function activeIs(frame, name) {
  const active = await frame.$$eval(TAB_SELECTOR, (buttons, cls) => buttons.find((b) => b.classList.contains(cls))?.textContent.trim() ?? '', ACTIVE_CLASS);
  return active === name;
}

/** Sends SIGTERM to the pid in the stand-in's pid file, only when the file exists and that pid answers kill(pid, 0); no other process. */
function stopStandIn(handoffDir) {
  const pidFile = join(handoffDir, 'stand-in.pid');
  if (!existsSync(pidFile)) return;
  const pid = Number.parseInt(readFileSync(pidFile, 'utf8').trim(), 10);
  if (!Number.isInteger(pid) || pid <= 0) return;
  try {
    process.kill(pid, 0);
  } catch {
    return;
  }
  process.kill(pid, 'SIGTERM');
}

async function main() {
  const servePath = process.argv[2] ?? '/tmp/c4-live/serve.json';
  const answersPath = process.argv[3] ?? '/tmp/c4-live/ide/answers.json';
  const studioAnswersPath = process.argv[4] ?? DEFAULT_STUDIO_ANSWERS;
  const dispatchedPath = process.argv[5] ?? DEFAULT_DISPATCHED;
  const serveStudio = process.env.JAWATA_SERVE_STUDIO ?? DEFAULT_SERVE_STUDIO;

  let puppeteer;
  try {
    puppeteer = await import('puppeteer-core');
  } catch {
    console.log('READ screens-record: FAIL puppeteer-core cannot be imported');
    return 2;
  }
  if (!existsSync(ELECTRON)) {
    console.log(`READ screens-record: FAIL no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }
  if (!existsSync(serveStudio)) {
    console.log(`READ screens-record: FAIL the serve studio stand-in is missing at ${serveStudio}`);
    return 2;
  }
  if (!existsSync(servePath)) {
    console.log(`READ screens-record: FAIL serve.json is missing at ${servePath}; run the studio's live-serve row first`);
    return 2;
  }
  const serve = serveReading(readFileSync(servePath, 'utf8'));
  if (!serve.ok) {
    console.log(`READ screens-record: FAIL ${serve.why}`);
    return 2;
  }
  try {
    readFileSync(join(DIST, 'screens-webview.js'), 'utf8');
    const holdsRecorder = readdirSync(DIST).filter((name) => name.endsWith('.js'))
      .some((name) => readFileSync(join(DIST, name), 'utf8').includes('JAWATA_SCREENS_RECORD'));
    if (!holdsRecorder) {
      console.log('READ screens-record: FAIL the built chat extension holds no screens recorder');
      return 2;
    }
  } catch (error) {
    console.log(`READ screens-record: FAIL the built chat bundle is unreadable: ${error.code ?? error.message}`);
    return 2;
  }

  // The studio's calls: the keys of the studio answers file, in its order. A file with no calls is refused before any folder is made.
  const studioText = existsSync(studioAnswersPath) ? readFileSync(studioAnswersPath, 'utf8') : '';
  const names = callNamesOf(studioText);
  if (names.length === 0) {
    console.log(`READ screens-record: FAIL the studio answers file at ${studioAnswersPath} is missing or holds no calls`);
    return 2;
  }

  // Per-run folders under /tmp: the run's HOME with its handoff folder, scratch folder and settings; the recorder writes answersPath.
  const folders = makeRunFolders('/tmp');
  const handoffDir = join(folders.home, 'handoff');
  const scratch = join(folders.home, 'scratch-folder');
  const configDir = join(folders.home, '.theia');
  mkdirSync(handoffDir, { recursive: true });
  mkdirSync(scratch, { recursive: true });
  mkdirSync(configDir, { recursive: true });
  writeFileSync(join(configDir, 'settings.json'), JSON.stringify(recordSettings(process.execPath, serveStudio, servePath, handoffDir)));
  rmSync(answersPath, { force: true });
  rmSync(`${answersPath}.error`, { force: true });
  rmSync(dispatchedPath, { force: true });
  mkdirSync(dirname(answersPath), { recursive: true });
  mkdirSync(dirname(dispatchedPath), { recursive: true });
  const standIn = makeStandInPath(folders.home);
  assertNoRealAgent(standIn, standIn);
  const env = { ...uxLaunchEnvironment(process.env, { home: folders.home, standIn }), THEIA_CONFIG_DIR: configDir, JAWATA_SCREENS_RECORD: answersPath };

  let child = null;
  let ended = null;
  let browser = null;
  let ran = false;
  let code = 2;
  try {
    const logFd = openSync(APP_LOG, 'w');
    child = spawn(ELECTRON, [...commentsLaunchArguments(ROOT, DEBUG_PORT, folders.profile, scratch), '--log-level=debug'], { cwd: ROOT, stdio: ['ignore', logFd, logFd], env });
    closeSync(logFd);
    child.on('exit', (exitCode, signal) => { ended = { code: exitCode, signal }; });
    const until = Date.now() + WAIT.debugPortMs;
    while (ended === null && !(await debugPortAnswers())) {
      if (Date.now() > until) throw new Error(`no debug port on ${DEBUG_URL} within ${WAIT.debugPortMs} ms`);
      await sleep(500);
    }
    if (ended !== null) throw new Error(`the app ended before its debug port answered (exit ${ended.code})`);

    browser = await puppeteer.default.connect({ browserURL: DEBUG_URL, defaultViewport: null });
    const pages = await browser.pages();
    const index = pageChoice(pages.map((p) => p.url()));
    if (index === -1) throw new Error('could not find the window');
    const page = pages[index];
    await page.waitForSelector('#theia-app-shell', { timeout: WAIT.shellMs });
    await sleep(WAIT.startMs);

    await page.keyboard.press('F1');
    await sleep(WAIT.settleMs);
    await page.keyboard.type(SCREENS_VIEW_QUERY);
    await page.keyboard.press('Enter');
    let frame = await waitForScreensFrame(page, WAIT.screensMs);
    if (frame === null && (await clickScreensHeader(page))) frame = await waitForScreensFrame(page, WAIT.screensMs);
    if (frame === null) throw new Error('no Screens frame');
    ran = true;

    // Each tab: click it, poll (clicking again) until it is the active tab, then let it settle.
    const labels = await frame.$$eval(TAB_SELECTOR, (buttons) => buttons.map((button) => button.textContent.trim()));
    for (let tabIndex = 0; tabIndex < labels.length; tabIndex += 1) {
      let buttons = await frame.$$(TAB_SELECTOR);
      await buttons[tabIndex].click();
      const until2 = Date.now() + WAIT.loadMs;
      while (!(await activeIs(frame, labels[tabIndex])) && Date.now() < until2) {
        await sleep(WAIT.pollMs);
        buttons = await frame.$$(TAB_SELECTOR);
        await buttons[tabIndex].click();
      }
      await sleep(WAIT.settleMs);
    }

    // The calls: each studio name is posted into the Screens frame as a window message to the host (see the top comment). The host
    // answers to the webview id on the frame element; a frame without one posts nothing.
    const holder = await frame.frameElement();
    const webviewId = holder ? await holder.evaluate((el) => el.dataset.webviewId ?? '') : '';
    const dispatched = [];
    for (const [index, name] of names.entries()) {
      if (!NO_ARGUMENT_CALLS.includes(name)) {
        console.log(`NOT BUILT: ${name}: its arguments need the fixtures folder through the old replay's argsOf (packages/vscode/src/test-visual/screensReplay.ts), which this driver does not read yet`);
        continue;
      }
      if (webviewId === '') {
        console.log(`NOT BUILT: ${name}: the Screens frame element holds no webview id (webview.js:188)`);
        continue;
      }
      await frame.evaluate((message) => window.parent.postMessage(message, '*'), { target: webviewId, ...callMessage(callEnvelopeId(index), name, []) });
      dispatched.push(name);
    }
    const dispatchedText = dispatched.map((name) => `${name}\n`).join('');
    writeFileSync(dispatchedPath, dispatchedText);

    // The wait: until the answers file holds every dispatched name, or the error file appears, or the replay wait passes.
    const errorFile = `${answersPath}.error`;
    const readAnswers = () => (existsSync(answersPath) ? readFileSync(answersPath, 'utf8') : '');
    const untilReplay = Date.now() + WAIT.replayMs;
    while (Date.now() < untilReplay) {
      if (existsSync(errorFile) || dispatchComparison(dispatchedText, readAnswers()).missing.length === 0) break;
      await sleep(WAIT.pollMs);
    }
    const errorText = existsSync(errorFile) ? readFileSync(errorFile, 'utf8') : '';
    const comparison = dispatchComparison(dispatchedText, readAnswers());
    console.log(compareLine(comparison, errorText));
    console.log(`DIAG screens-record: answers file ${answersPath}; dispatched file ${dispatchedPath}`);
    code = compareExitCode({ ran, comparison, errorText });
  } catch (error) {
    console.log(`READ screens-record: FAIL ${error.message}`);
    code = compareExitCode({ ran, comparison: dispatchComparison('', ''), errorText: '' });
  } finally {
    if (browser !== null) await browser.disconnect();
    // The app is stopped by the child this driver started; the stand-in only by its own pid file; the run folders go last.
    if (child !== null) await stopApp(child, () => ended !== null);
    stopStandIn(handoffDir);
    removeRunFolders(folders);
  }
  return code;
}

process.exitCode = await main();
