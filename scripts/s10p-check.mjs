// The Seats window check of the C5 audit (the window row `s10p-check`): starts the built app with the switchable stand-in studio
// (s10p-standin.mjs, a wrapper of screens-standin.mjs) and stand-in agents only, in a fresh HOME and profile under /tmp, opens the
// Screens view and its Seats tab, and prints one line per clause to the readers of s10p-reads.mjs:
//  - READ seats-engine-list: the seat names the stand-in studio holds are whole words of the Seats tab's text;
//  - READ seats-refused-reason: one seat change is tried through the On checkbox of the seat line; the stand-in engine refuses it,
//    and the page shows `<seat name>: <the engine's reason>` after the change;
//  - NOT BUILT profiler-hottest: the Screens page has no profiler screen (App.svelte lines 427-486 list the tabs);
//  - NOT BUILT adapter-second-host: the built app reads no extension-development switch, so the adapter suite cannot run in it.
// Exits 1 on any FAIL line, 2 when the app could not start, else 0 (a NOT BUILT line is neither).
// Written and syntax-checked, NOT run: no window, no build. The test manager runs it under the window lock.
// SERVED MODE (S10P_SERVED=1): the check runs against the live engine of /tmp/c4-live/serve.json instead of the stand-in studio. It writes
// studio-door.json (the door of the serve file) into the handoff folder and the agent environment (JAWATA_URL, JAWATA_KEY) into the settings;
// it starts no stand-in, takes the seat names from the engine's screens route (engineScreensCall), and clicks no seat control.
// Without S10P_SERVED the stand-in path below is unchanged.
//
// The one control clicked that changes anything is the On checkbox of the seat line (SEAT_CHECKBOX_SELECTOR, Seats.tsx lines 198-206);
// nothing else is clicked besides the Screens view and the Seats tab.
//
// GUESSES (inferred, to be confirmed on the first run):
//  - the way in: the palette query SCREENS_VIEW_QUERY (F1, type, Enter); as a fallback the view's part header SCREENS_VIEW_HEADER is
//    clicked (as screens-check.mjs does).
//  - the Seats tab: the `button.tab` whose text is Seats (App.svelte line 454).
//  - the refusal text: the stand-in engine's answer for seatChange, `the stand-in engine has no answer for seatChange`, which the
//    studio shows in the row's details (SeatsView.svelte lines 505-506) as String(error); its exact wording reaches the page through
//    the port's error text, which was not traced; the reading looks for it as a plain substring.
//  - the refusal is read from the page text after the checkbox click, polled for WAIT.switchMs (Seats.tsx lines 92-103, 167 draw it).
//  - the Seats tab text is the Screens frame's document innerText.
//  - the debug port 9347 and the app launch by the built electron binary, as screens-check.mjs does.
//  - the stand-in process ends by its pid file (stand-in.pid), only that pid, and only when it answers kill(pid, 0).
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCREENS_VIEW_HEADER, SCREENS_VIEW_QUERY } from './screens-reads.mjs';
import { answersFor, REFUSAL_REASON } from './s10p-standin.mjs';
import { seatsListReading, seatRefusedReading, notBuiltLine, adapterReading, seatSwitchDiag, collapsed, SEAT_CHECKBOX_SELECTOR, standInReadiness, seatsTabReading, doorFileReading, servedRefusalLine, seatNamesReading, seatBrainOf, engineRefusalReading, servedStudioSettings, screensRequestText, sseFramesOf, screensAnswerOf, blankBrainChange, workflowRefusalReading, WORKFLOW_REFUSAL_REASONS, workflowBoxesReading, workflowFailLine } from './s10p-reads.mjs';
import { serveReading } from './java-real-reads.mjs';
import { frameHolding } from './wizard-reads.mjs';
import { uxLaunchEnvironment } from './ux-reads.mjs';
import { commentsLaunchArguments } from './comments-reads.mjs';
import { assertNoRealAgent, makeStandInPath } from './agent-path.mjs';
import { makeRunFolders, removeRunFolders, stopApp } from './window-profile.mjs';
import { appFailureBlock, pageChoice } from './window-reads.mjs';

const SHOTS = '/tmp/28l-s10p-check';
const APP_LOG = join(SHOTS, 's10p-app.log');
const DEBUG_PORT = 9347;
const DEBUG_URL = `http://127.0.0.1:${DEBUG_PORT}`;
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ELECTRON = join(ROOT, 'node_modules', 'electron', 'dist', 'electron');
const STAND_IN = join(ROOT, 'scripts', 's10p-standin.mjs');
const RELAY = join(ROOT, 'scripts', 's10p-served-studio.mjs');
const WAIT = { debugPortMs: 120000, shellMs: 120000, startMs: 3000, settleMs: 800, screensMs: 30000, pollMs: 500, switchMs: 10000, standInMs: 30000, seatsMs: 20000, engineMs: 15000 };
const SERVE_JSON = '/tmp/c4-live/serve.json';
const SERVED = process.env.S10P_SERVED === '1';
const TAB_SELECTOR = 'button.tab';
const SEATS_TAB = 'Seats';
const WORKFLOW_TAB = 'Workflow';

// The two clauses this build cannot measure, with the cause read from the files named in the comments of this driver.
const PROFILER_CAUSE = 'the Screens page has no profiler screen (packages/studio-screens/src/App.svelte lines 427-486 list the tabs: Dashboard, Memory, Reporting, Seats, Workflow, Comments when enabled, Settings, Help)';
const ADAPTER_CAUSE = 'the built app reads no extensionDevelopmentPath or extensionTestsPath switch (searched scripts/ and node_modules/@theia/core/lib/electron-main: no file), and the adapter suite is run by @vscode/test-cli in a VS Code host (packages/vscode/.vscode-test.mjs)';
// Set to true only when a clause is measurable; the readings are then applied to the captured output, which this build does not produce.
const PROFILER_BUILT = false;
const ADAPTER_BUILT = false;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The serve values of the served run ({ engineUrl, engineToken }), set in main; they are never printed.
let SERVE = null;
let screensId = 0;

/**
 * One call of the engine's screens route: the event stream is opened, the request is posted (202 expected), and the answer with the
 * same id is read from the stream within WAIT.engineMs; the stream is always aborted at the end. Answers { status, result, error }.
 * The engine's address and token are never printed.
 *
 * @param {string} method
 * @param {unknown} params
 * @returns {Promise<{ status: number, result: unknown, error: string | undefined }>}
 */
async function engineScreensCall(method, params) {
  screensId += 1;
  const id = screensId;
  const conn = `s10p-${process.pid}-${id}`;
  const headers = { Authorization: `Bearer ${SERVE.engineToken}` };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WAIT.engineMs);
  try {
    const stream = await fetch(`${SERVE.engineUrl}/screens/events?conn=${conn}`, { headers, signal: controller.signal });
    const reader = stream.body.getReader();
    const decoder = new TextDecoder();
    const post = await fetch(`${SERVE.engineUrl}/screens?conn=${conn}`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: screensRequestText(id, method, params),
      signal: controller.signal,
    });
    if (post.status !== 202) return { status: post.status, result: undefined, error: undefined };
    let pending = '';
    const frames = [];
    let answer;
    while (answer === undefined) {
      const { value, done } = await reader.read();
      if (done) break;
      const parsed = sseFramesOf(pending + decoder.decode(value, { stream: true }));
      pending = parsed.rest;
      frames.push(...parsed.frames);
      answer = screensAnswerOf(frames, id);
    }
    if (answer === undefined) return { status: 202, result: undefined, error: 'the engine does not answer within the limit' };
    return answer.ok ? { status: 202, result: answer.result, error: undefined } : { status: 202, result: undefined, error: answer.error };
  } catch {
    return { status: 0, result: undefined, error: 'the engine does not answer: the call failed' };
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

async function debugPortAnswers() {
  try {
    return (await fetch(`${DEBUG_URL}/json/version`)).ok;
  } catch {
    return false;
  }
}

/** The text the Screens frame shows: its document's visible text. */
async function frameText(frame) {
  return frame.evaluate(() => document.body.innerText);
}

/** The Screens frame: the frame holding the tab bar, searched for WAIT.screensMs. */
async function waitForScreensFrame(page) {
  const until = Date.now() + WAIT.screensMs;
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

/** Ends the stand-in by its pid file: only that pid, and only when it answers kill(pid, 0). */
function stopStandIn(handoffDir) {
  if (handoffDir === null) return;
  const pidFile = join(handoffDir, 'stand-in.pid');
  if (!existsSync(pidFile)) return;
  const pid = Number.parseInt(readFileSync(pidFile, 'utf8').trim(), 10);
  if (!Number.isInteger(pid) || pid <= 0) return;
  try {
    process.kill(pid, 0);
    process.kill(pid, 'SIGTERM');
  } catch {
    // The stand-in has already ended.
  }
}

/**
 * The Workflow tab's own refusal reading: the tab is opened, its Locked button is pressed until it reads Unlocked, the pm box is dragged
 * onto the developer box inside the Screens frame (the page's own dragstart, dragover and drop run), and the texts of the `.project-error`
 * elements the page draws are read. Every miss is a FAIL line naming what was not found. Nothing is posted and no engine call is made here.
 */
async function workflowRefusal({ frame, page, labels, say }) {
  // Every failure exit: one picture first, then the boxes the page draws and the error texts it draws, in the FAIL line.
  const failWith = async (what) => {
    const shotFail = join(SHOTS, 's10p-workflow-fail.png');
    try {
      await page.screenshot({ path: shotFail });
      say(`PICTURE ${shotFail}`);
    } catch {
      // No picture: the reading below stands.
    }
    const boxNames = await frame.$$eval('.box', (boxes) => boxes.map((box) => box.querySelector('.n')?.textContent.trim() ?? ''));
    const errors = await frame.$$eval('.project-error', (elements) => elements.map((element) => element.textContent));
    say(workflowFailLine({ what, boxNames, errors }));
  };
  const workflowIndex = labels.indexOf(WORKFLOW_TAB);
  if (workflowIndex === -1) return failWith(`no tab named ${WORKFLOW_TAB}`);
  const buttons = await frame.$$(TAB_SELECTOR);
  await buttons[workflowIndex].click();
  await sleep(WAIT.settleMs);
  const locked = await frame.evaluate(() => {
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Locked');
    if (!button) return false;
    button.click();
    return true;
  });
  if (!locked) return failWith('no Locked button on the Workflow tab');
  const unlockUntil = Date.now() + WAIT.switchMs;
  let unlocked = false;
  while (!unlocked && Date.now() < unlockUntil) {
    unlocked = await frame.evaluate(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Unlocked'));
    if (!unlocked) await sleep(WAIT.pollMs);
  }
  // The seat boxes are drawn once the Workflow tab has answered: they are waited for, up to WAIT.switchMs, before the drag.
  const boxesUntil = Date.now() + WAIT.switchMs;
  const readBoxNames = () => frame.$$eval('.box', (boxes) => boxes.map((box) => box.querySelector('.n')?.textContent.trim() ?? ''));
  let boxes = workflowBoxesReading({ boxNames: await readBoxNames(), want: ['pm', 'developer'] });
  while (!boxes.ready && Date.now() < boxesUntil) {
    await sleep(WAIT.pollMs);
    boxes = workflowBoxesReading({ boxNames: await readBoxNames(), want: ['pm', 'developer'] });
  }
  if (!boxes.ready) return failWith(`the ${boxes.missing[0]} box was not found`);
  const dragged = await frame.evaluate((names) => {
    const boxOf = (name) => [...document.querySelectorAll('.box')].find((box) => box.querySelector('.n')?.textContent.trim() === name);
    const from = boxOf(names.from);
    const to = boxOf(names.to);
    if (!from) return { missing: names.from };
    if (!to) return { missing: names.to };
    if (from.getAttribute('draggable') !== 'true') return { notDraggable: true };
    const data = new DataTransfer();
    from.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: data }));
    to.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data }));
    to.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
    return { dropped: true };
  }, { from: 'pm', to: 'developer' });
  if (dragged.missing !== undefined) return failWith(`the ${dragged.missing} box was not found`);
  if (dragged.notDraggable) {
    return failWith('the pm box is not draggable (the seat has no seat file)');
  }
  const readDrawn = () => frame.$$eval('.project-error', (elements) => elements.map((element) => element.textContent));
  const drawnUntil = Date.now() + WAIT.switchMs;
  let drawn = await readDrawn();
  while (!drawn.join(' ').includes(WORKFLOW_REFUSAL_REASONS[0]) && Date.now() < drawnUntil) {
    await sleep(WAIT.pollMs);
    drawn = await readDrawn();
  }
  say(workflowRefusalReading({ drawn }));
  // One picture of the window with the page's refusal drawn; a failed screenshot changes nothing else.
  const shot = join(SHOTS, 's10p-workflow-refusal.png');
  try {
    await page.screenshot({ path: shot });
    say(`PICTURE ${shot}`);
  } catch {
    // No picture: the reading above stands.
  }
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  // The served mode reads the live engine first: a missing or unreadable serve file stops the check before any app is started.
  let serve = null;
  let doorText = null;
  if (SERVED) {
    if (!existsSync(SERVE_JSON)) {
      console.log(`FAIL s10p-check: no running engine: ${SERVE_JSON} is missing`);
      return 2;
    }
    const serveText = readFileSync(SERVE_JSON, 'utf8');
    serve = serveReading(serveText);
    if (!serve.ok) {
      console.log(`FAIL s10p-check: no running engine: ${serve.why}`);
      return 2;
    }
    const door = doorFileReading(serveText);
    if (!door.ok) {
      console.log(`FAIL s10p-check: no running engine: ${door.why}`);
      return 2;
    }
    doorText = door.text;
    SERVE = serve;
  }
  let puppeteer;
  try {
    puppeteer = await import('puppeteer-core');
  } catch {
    console.log('s10p check: puppeteer-core cannot be imported');
    return 2;
  }
  if (!existsSync(ELECTRON)) {
    console.log(`s10p check: no Electron binary at ${ELECTRON}; run npm install first`);
    return 2;
  }

  const lines = [];
  const say = (line) => {
    lines.push(line);
    console.log(line);
  };
  const folders = makeRunFolders('/tmp');
  let child = null;
  let ended = null;
  let logFd = null;
  let browser = null;
  let handoffDir = null;
  try {
    // (a) the app environment: HOME at the run's home, PATH at one stand-in folder; a real agent program on it is refused.
    const standIn = makeStandInPath(folders.home);
    assertNoRealAgent(standIn, standIn);
    handoffDir = join(folders.home, 'handoff');
    const scratch = join(folders.home, 'scratch-folder');
    mkdirSync(handoffDir, { recursive: true });
    mkdirSync(scratch, { recursive: true });
    const configDir = join(folders.home, '.theia');
    mkdirSync(configDir, { recursive: true });
    // The stand-in settings start the stand-in studio; the served settings start no studio: the agent carries the engine's address and key,
    // and the handoff folder holds the door file (the studio's handoffDir, read by the Screens page, screensOwners.ts line 66).
    const settings = SERVED
      ? servedStudioSettings({ handoffDir, nodePath: process.execPath, relayPath: RELAY, servePath: SERVE_JSON, serve })
      : { jawataChat: { studio: { command: process.execPath, args: [STAND_IN, handoffDir, 'none'], handoffDir }, screens: true } };
    writeFileSync(join(configDir, 'settings.json'), JSON.stringify(settings));
    if (SERVED) writeFileSync(join(handoffDir, 'studio-door.json'), doorText, { mode: 0o600 });
    const env = { ...uxLaunchEnvironment(process.env, { home: folders.home, standIn }), THEIA_CONFIG_DIR: configDir };

    // (b) the app, with the debug port and the run's own profile and scratch folder; its output goes into the log file.
    logFd = openSync(APP_LOG, 'w');
    child = spawn(ELECTRON, [...commentsLaunchArguments(ROOT, DEBUG_PORT, folders.profile, scratch), '--log-level=debug'], { cwd: ROOT, stdio: ['ignore', logFd, logFd], env });
    closeSync(logFd);
    logFd = null;
    child.on('exit', (exitCode, signal) => { ended = { code: exitCode, signal }; });
    const until = Date.now() + WAIT.debugPortMs;
    while (ended === null && !(await debugPortAnswers())) {
      if (Date.now() > until) throw new Error(`no debug port on ${DEBUG_URL} within ${WAIT.debugPortMs} ms`);
      await sleep(500);
    }
    if (ended !== null) {
      for (const line of appFailureBlock(ended.code, ended.signal, readFileSync(APP_LOG, 'utf8'))) say(line);
      return 2;
    }

    const puppeteerBrowser = await puppeteer.default.connect({ browserURL: DEBUG_URL, defaultViewport: null });
    browser = puppeteerBrowser;
    const pages = await browser.pages();
    const index = pageChoice(pages.map((p) => p.url()));
    if (index === -1) {
      say('READ seats-engine-list: FAIL could not find the window');
      return 1;
    }
    const page = pages[index];
    await page.waitForSelector('#theia-app-shell', { timeout: WAIT.shellMs });
    await sleep(WAIT.startMs);

    // The stand-in studio must be up before the Screens view is opened: it writes stand-in.pid into the handoff folder when it is up.
    const readyStart = Date.now();
    // In the served mode no stand-in is started, so there is no readiness wait: the state is taken as up.
    let readiness = { state: SERVED ? 'up' : 'waiting' };
    while (readiness.state === 'waiting') {
      readiness = standInReadiness({ entries: readdirSync(handoffDir), waitedMs: Date.now() - readyStart, limitMs: WAIT.standInMs });
      if (readiness.state === 'waiting') await sleep(WAIT.pollMs);
    }
    if (readiness.state === 'down') {
      say(readiness.line);
      say(`DIAG handoff-folder: ${readdirSync(handoffDir).join(', ') || '(nothing)'}`);
      return 1;
    }

    // (c) open the Screens view: the palette query first; as a fallback the view's part header.
    await page.keyboard.press('F1');
    await sleep(WAIT.settleMs);
    await page.keyboard.type(SCREENS_VIEW_QUERY);
    await page.keyboard.press('Enter');
    let frame = await waitForScreensFrame(page);
    if (frame === null && (await clickScreensHeader(page))) {
      frame = await waitForScreensFrame(page);
    }
    if (frame === null) {
      say('READ seats-engine-list: FAIL no Screens frame: the tab bar was not found after the palette and the part header');
      say('READ seats-refused-reason: FAIL no Screens frame');
      return 1;
    }

    // (d) the Seats tab, and its text.
    const labels = await frame.$$eval(TAB_SELECTOR, (buttons) => buttons.map((button) => button.textContent.trim()));
    const seatsIndex = labels.indexOf(SEATS_TAB);
    if (seatsIndex === -1) {
      say(`READ seats-engine-list: FAIL no tab named ${SEATS_TAB}; the tabs are ${JSON.stringify(labels)}`);
      say('READ seats-refused-reason: FAIL no Seats tab');
    } else {
      // The served run reads the seat list through the studio door before the Seats tab is read (seatsView answers the seats and their brains).
      let view = null;
      let namesReading = null;
      if (SERVED) {
        const viewReply = await engineScreensCall('seatsView', {});
        view = viewReply.result;
        namesReading = seatNamesReading(viewReply.result);
      }
      const buttons = await frame.$$(TAB_SELECTOR);
      await buttons[seatsIndex].click();
      await sleep(WAIT.settleMs);
      const seatNames = SERVED
        ? (namesReading.ok ? namesReading.names : null)
        : answersFor(handoffDir).seatsView.seats.map((seat) => seat.name);
      // The seat list may come in after the tab click: the tab text is polled until the seat list reads ok or WAIT.seatsMs has passed.
      const seatsStart = Date.now();
      let verdict = seatNames === null
        ? { done: true, line: `READ seats-engine-list: FAIL the real engine's seat list could not be read through the studio door: ${namesReading.why}` }
        : { done: false };
      while (!verdict.done) {
        const tabNow = await frameText(frame);
        verdict = seatsTabReading({ tabText: tabNow, seatNames, waitedMs: Date.now() - seatsStart, limitMs: WAIT.seatsMs });
        if (!verdict.done) await sleep(WAIT.pollMs);
      }
      say(verdict.line);
      if (verdict.line.includes(': FAIL ')) {
        const labelsNow = await frame.$$eval(TAB_SELECTOR, (tabs) => tabs.map((tab) => tab.textContent.trim()));
        say(`DIAG tab-labels: ${JSON.stringify(labelsNow)}`);
        say(`DIAG standin-pid: ${existsSync(join(handoffDir, 'stand-in.pid')) ? 'present' : 'absent'}`);
      }
      // One picture of the window as the Seats tab reads now; a failed screenshot changes nothing else.
      const shot = join(SHOTS, 's10p-seats-tab.png');
      try {
        await page.screenshot({ path: shot });
        say(`PICTURE ${shot}`);
      } catch {
        // No picture: the readings above stand.
      }

      // (e) one seat change through the On checkbox of its seat line; the stand-in engine refuses it, and the page draws the refusal
      // as `<seat name>: <error message>`, which is read after the click. The checkbox is looked for in a wait: the seat lines are
      // drawn once the seat list has come in, which can be after the tab click.
      if (SERVED) {
        // The Workflow tab's own refusal: the page's Unlock button, then the page's own drag and drop (pm onto developer, a cycle); the page
        // draws the engine's refusal. Only the page's own events run, inside the Screens frame; the step runs only with a seat list.
        if (seatNames !== null) {
          await workflowRefusal({ frame, page, labels, say });
        }
        say('NOTE seats-engine-refusal is a second reading, labelled as such: a direct engine call on the screens route (seatChange, a Brain change that names no brain), not a page action');
        if (seatNames === null) {
          say('READ seats-engine-refusal: FAIL no seat to change: the seat list did not read');
        } else {
          const seat = seatNames[0];
          const brainBefore = seatBrainOf(view, seat);
          const changeReply = await engineScreensCall('seatChange', blankBrainChange(seat));
          const viewAfter = await engineScreensCall('seatsView', {});
          const brainAfter = seatBrainOf(viewAfter.result, seat);
          const secrets = [serve.engineUrl, serve.engineToken];
          say(engineRefusalReading({ reply: changeReply, brainBefore, brainAfter, secrets }));
        }
      } else {
      const seatName = answersFor(handoffDir).seatsView.seats[0].name;
      let checkbox = null;
      const switchUntil = Date.now() + WAIT.switchMs;
      while (checkbox === null && Date.now() < switchUntil) {
        checkbox = await frame.$(SEAT_CHECKBOX_SELECTOR);
        if (checkbox === null) await sleep(WAIT.pollMs);
      }
      if (checkbox === null) {
        const line = await frame.$('.seat-line');
        const lineHtml = line === null ? null : await line.evaluate((element) => element.outerHTML);
        const tabNow = await frameText(frame);
        for (const diagLine of seatSwitchDiag({ lineHtml, tabText: tabNow })) say(diagLine);
        say(`READ seats-refused-reason: FAIL no seat checkbox on the Seats tab, it reads ${collapsed(tabNow, 160)}`);
      } else {
        await checkbox.click();
        let after = await frameText(frame);
        const refusedUntil = Date.now() + WAIT.switchMs;
        while (!after.includes(REFUSAL_REASON) && Date.now() < refusedUntil) {
          await sleep(WAIT.pollMs);
          after = await frameText(frame);
        }
        say(seatRefusedReading({ tabText: after, reason: REFUSAL_REASON, seatName }));
        // One picture of the window with the refusal drawn; a failed screenshot changes nothing else.
        const shotRefusal = join(SHOTS, 's10p-seats-refusal.png');
        try {
          await page.screenshot({ path: shotRefusal });
          say(`PICTURE ${shotRefusal}`);
        } catch {
          // No picture: the reading above stands.
        }
      }
      }
    }

    // (f) the two clauses this build cannot measure: each prints its NOT BUILT line with its cause.
    if (PROFILER_BUILT) {
      say('READ profiler-hottest: FAIL the profiler reading is not wired in this build');
    } else {
      say(notBuiltLine('profiler-hottest', PROFILER_CAUSE));
    }
    if (ADAPTER_BUILT) {
      const suiteOutput = readFileSync(join(SHOTS, 'adapter-suite.txt'), 'utf8');
      say(adapterReading({ suiteOutput }));
    } else {
      say(notBuiltLine('adapter-second-host', ADAPTER_CAUSE));
    }
    return lines.some((line) => line.includes(': FAIL ')) ? 1 : 0;
  } catch (error) {
    say(`READ seats-engine-list: FAIL could not read: ${error.message}`);
    return 1;
  } finally {
    if (logFd !== null) closeSync(logFd);
    if (browser !== null) await browser.disconnect();
    if (child !== null) await stopApp(child, () => ended !== null);
    if (!SERVED) stopStandIn(handoffDir);
    removeRunFolders(folders);
  }
}

process.exitCode = await main();
