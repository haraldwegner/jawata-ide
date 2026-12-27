// The debugger half of the Java command window check. It drives the app's Debug views with real clicks and keys for the six debug
// requests and prints one READ or NOT BUILT line per request, each after its picture.
//
// GUESSES (inferred from the Theia sources in node_modules/@theia/debug; to be confirmed on the first window run):
// - the Debug toolbar buttons carry their names in a title or aria-label: 'Pause', 'Stop', 'Restart'. The sources that send the requests:
//   pause from debug-thread.js:66; restart from debug-session.js:364 only when canRestart (debug-session.js:354, supportsRestartRequest);
//   terminate from debug-session.js:373 only when canTerminate (debug-session.js:351, supportsTerminateRequest).
// - the Breakpoints view has a checkbox per exception filter whose label contains 'caught' (setExceptionBreakpoints, debug-session.js:641).
// - the Breakpoints view has a button titled 'Add Function Breakpoint' (setFunctionBreakpoints, debug-session.js:659).
// - a paused thread draws stack frames with the class theia-debug-stack-frame; sessions are drawn with theia-debug-session; errors with theia-error.
// - restart is driven from a session started by the palette command 'Debug: Start Debugging' when no session is shown (the jawata debug type).
// - attach: the debuggers contribution of packages/vscode-java/package.json has launch properties only and no attach configuration, and
//   no Theia source sends an attach request on a control, so attach is NOT BUILT (read in that file, not guessed).
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { dapLine, notBuiltDebugLine } from './java-commands-reads.mjs';

const LOOP_SOURCE = `public class Loop {
  public static void main(String[] args) throws Exception {
    while (true) {
      Thread.sleep(100);
      if (new java.io.File(args[0]).exists()) {
        throw new IllegalStateException("flag seen");
      }
    }
  }
}
`;

/**
 * The centre of the first enabled element whose title or aria-label matches the pattern, or null when there is none. A greyed control (Theia
 * gives it the class theia-mod-disabled and keeps it drawn) is not on the page for this check: after a session ends its Stop is greyed, not gone.
 */
export async function findControl(page, pattern) {
  return page.evaluate(src => {
    const re = new RegExp(src);
    const el = [...document.querySelectorAll('[title], [aria-label]')]
      .find(e => !e.classList.contains('theia-mod-disabled')
        && (re.test(e.getAttribute('title') ?? '') || re.test(e.getAttribute('aria-label') ?? '')));
    if (!el) { return null; }
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, pattern);
}

/** A real mouse click on the control; answers its point, or null when the control is not on the page. */
async function clickControl(page, pattern) {
  const point = await findControl(page, pattern);
  if (point === null) { return null; }
  await page.mouse.click(point.x, point.y);
  return point;
}

/** The first error text the page draws, or an empty text. */
async function errorTextOf(page) {
  return page.evaluate(() => document.querySelector('.theia-error')?.textContent ?? '');
}

/** Polls the check until it answers a truthy value or the document limit passes; answers that value or null. */
async function until(check, wait, sleep) {
  const end = Date.now() + wait.docMs;
  while (Date.now() < end) {
    const value = await check();
    if (value) { return value; }
    await sleep(wait.pollMs);
  }
  return null;
}

/** pause: the Pause control; the effect is a stack frame in the call stack of the paused thread. */
export async function drivePause({ page, sleep, wait }) {
  // the Debug view draws its toolbar a moment after the session starts, so the Pause control is awaited before the click
  const shown = await until(async () => (await findControl(page, '^Pause')) !== null, wait, sleep);
  if (shown === null) { return { notBuilt: true }; }
  // run 9h: a pause sent before the debuggee's launch handshake is refused by the engine, so the thread row main is awaited before the click
  await until(() => page.evaluate(() => [...document.querySelectorAll('.theia-debug-thread .label')].some(e => (e.textContent ?? '').trim() === 'main')), wait, sleep);
  const point = await clickControl(page, '^Pause');
  if (point === null) { return { notBuilt: true }; }
  let clicks = 1;
  await sleep(wait.settleMs);
  const stackFrameDrawn = () => page.evaluate(() => document.querySelectorAll('.theia-debug-stack-frame').length > 0);
  let seen = await until(stackFrameDrawn, wait, sleep);
  if (!seen && await clickControl(page, '^Pause') !== null) {
    clicks += 1;
    await sleep(wait.settleMs);
    seen = await until(stackFrameDrawn, wait, sleep);
  }
  const error = await errorTextOf(page);
  if (error) { return { ok: false, detail: error, point }; }
  return seen ? { ok: true, detail: 'the call stack shows a frame of the paused thread', point } : { ok: false, detail: `no stack frame drawn after the pause (Pause clicked ${clicks} times)`, point };
}

/**
 * terminate: the Stop control; the effect is that no session is left in the Debug view. Gone is an enabled Stop that is no longer on the
 * page, or the page text saying (Stopped): Theia greys the Stop of an ended session and keeps it drawn, so the grey alone is not the mark.
 */
export async function driveTerminate({ page, sleep, wait }) {
  const point = await clickControl(page, '^Stop');
  if (point === null) { return { notBuilt: true }; }
  await sleep(wait.settleMs);
  const gone = await until(async () => {
    if ((await findControl(page, '^Stop')) === null) { return true; }
    return page.evaluate(() => (document.body.innerText ?? '').includes('(Stopped)'));
  }, wait, sleep);
  const error = await errorTextOf(page);
  if (error) { return { ok: false, detail: error, point }; }
  return gone ? { ok: true, detail: 'the session is gone from the Debug view', point } : { ok: false, detail: 'the Stop control is still drawn', point };
}

/** Runs a command of the app from its palette: Control+Shift+P, the command's text, Enter, then a settle of the window. */
async function runPaletteCommand(page, text, sleep, wait) {
  await page.keyboard.down('Control');
  await page.keyboard.down('Shift');
  await page.keyboard.press('KeyP');
  await page.keyboard.up('Shift');
  await page.keyboard.up('Control');
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await sleep(wait.settleMs);
}

/**
 * restart: the Restart control of a session; starts a session from the palette when no enabled Restart is shown (a greyed one counts as
 * none). The restart is shown when an enabled Pause control is drawn (a running session) and the page text does not say (Stopped).
 */
export async function driveRestart({ page, sleep, wait }) {
  if ((await findControl(page, '^Restart')) === null) {
    await runPaletteCommand(page, 'Debug: Start Debugging', sleep, wait);
  }
  const point = await clickControl(page, '^Restart');
  if (point === null) { return { notBuilt: true }; }
  await sleep(wait.settleMs);
  const shown = await until(async () => {
    if ((await findControl(page, '^Pause')) === null) { return false; }
    return page.evaluate(() => !(document.body.innerText ?? '').includes('(Stopped)'));
  }, wait, sleep);
  const error = await errorTextOf(page);
  if (error) { return { ok: false, detail: error, point }; }
  return shown ? { ok: true, detail: 'a running session is shown after the restart', point } : { ok: false, detail: 'no session shown after the restart', point };
}

/** exception-breakpoints: the caught checkbox of the Breakpoints view, clicked; the effect is that it stays checked with no error. */
async function driveExceptionBreakpoints({ page, sleep, wait }) {
  await clickControl(page, '^Breakpoints$');
  await sleep(wait.settleMs);
  const point = await page.evaluate(() => {
    const label = [...document.querySelectorAll('label')].find(l => /caught/i.test(l.textContent ?? ''));
    const box = label?.querySelector('input[type=checkbox]');
    if (!box) { return null; }
    const r = box.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  if (point === null) { return { notBuilt: true }; }
  await page.mouse.click(point.x, point.y);
  await sleep(wait.settleMs);
  const checked = await page.evaluate(() => {
    const label = [...document.querySelectorAll('label')].find(l => /caught/i.test(l.textContent ?? ''));
    return label?.querySelector('input[type=checkbox]')?.checked === true;
  });
  const error = await errorTextOf(page);
  if (error) { return { ok: false, detail: error, point }; }
  return checked ? { ok: true, detail: 'the caught exception checkbox is checked and no error is drawn', point } : { ok: false, detail: 'the caught exception checkbox is not checked', point };
}

/**
 * function-breakpoints: the dialog opens by the palette command 'Debug: Add Function Breakpoint' (the Breakpoints view's button is drawn only
 * while that view is hovered or focused, so a click on it did not open the dialog); then the name typed; the effect is the name listed and
 * not unverified.
 */
export async function driveFunctionBreakpoints({ page, sleep, wait }) {
  await runPaletteCommand(page, 'Debug: Add Function Breakpoint', sleep, wait);
  await page.keyboard.type('demo.a.Loop.main');
  await page.keyboard.press('Enter');
  await sleep(wait.settleMs);
  const listed = await until(() => page.evaluate(() => {
    const text = document.body.innerText ?? '';
    return text.includes('demo.a.Loop.main') && !/unverified/i.test(text);
  }), wait, sleep);
  const error = await errorTextOf(page);
  if (error) { return { ok: false, detail: error }; }
  return listed ? { ok: true, detail: 'the function breakpoint demo.a.Loop.main is listed and not unverified' } : { ok: false, detail: 'the function breakpoint is not listed, or is unverified' };
}

/** The six debug requests, in the order their lines are printed; attach has no control and is NOT BUILT. */
const REQUESTS = [
  { request: 'attach', drive: null },
  { request: 'pause', drive: drivePause },
  { request: 'restart', drive: driveRestart },
  { request: 'exception-breakpoints', drive: driveExceptionBreakpoints },
  { request: 'function-breakpoints', drive: driveFunctionBreakpoints },
  { request: 'terminate', drive: driveTerminate },
];

/**
 * Runs the six debug checks. context: { page (the puppeteer page of the app window), say (prints one line), picture (takes a
 * screenshot and prints its PICTURE line; called before each line), sleep (ms), wait ({ settleMs, pollMs, docMs }), projectFolder
 * (the Maven project of the window), javaCommand (the absolute path of the java program; javac sits next to it), shotsFolder,
 * only (optional: an array of request names, such as ['pause', 'restart'], without the java-dap- prefix; null or undefined means all six).
 * Only the requests in only are driven and printed, in the fixed order; an unknown name in only is ignored. The debug target is started
 * only when at least one request is selected.
 * It compiles a small Loop program into shotsFolder/dap-target and runs it as a child it owns, kills that child in a finally, and never
 * throws: a step that cannot be driven prints a FAIL line for its request and the next request is tried.
 */
export async function runDapChecks(context) {
  const { page, picture, sleep, wait, javaCommand, shotsFolder } = context;
  const only = context.only ?? null;
  const selected = request => only === null || only.includes(request);
  const emit = context.say;
  if (!REQUESTS.some(({ request }) => selected(request))) { return; }
  const javac = join(dirname(javaCommand), 'javac');
  const targetFolder = join(shotsFolder, 'dap-target');
  if (!existsSync(javac)) {
    for (const { request } of REQUESTS) {
      if (!selected(request)) { continue; }
      emit(dapLine({ request, ok: false, detail: `no javac next to ${javaCommand}` }));
    }
    return;
  }
  try {
    mkdirSync(targetFolder, { recursive: true });
    writeFileSync(join(targetFolder, 'Loop.java'), LOOP_SOURCE);
    execFileSync(javac, ['-d', targetFolder, join(targetFolder, 'Loop.java')]);
  } catch (error) {
    for (const { request } of REQUESTS) { emit(dapLine({ request, ok: false, detail: `the Loop program did not compile: ${error.message}` })); }
    return;
  }
  const child = spawn(javaCommand, ['-cp', targetFolder, 'Loop', join(targetFolder, 'flag')], { stdio: 'ignore' });
  child.on('error', () => {});
  const SESSION_REQUESTS = ['pause', 'restart', 'function-breakpoints', 'terminate'];
  const needsSession = SESSION_REQUESTS.some(request => selected(request));
  const session = needsSession
    ? await startDebugSession({ page, sleep, wait, projectFolder: context.projectFolder, flagPath: join(targetFolder, 'flag') })
    : { started: true };
  const sessionMissing = needsSession && !session.started;
  try {
    for (const { request, drive } of REQUESTS) {
      if (!selected(request)) { continue; }
      if (sessionMissing && SESSION_REQUESTS.includes(request)) {
        await picture(page, `java-dap-${request}`);
        context.say(dapLine({ request, ok: false, detail: 'no debug session started: the Debug view shows no session' }));
        continue;
      }
      let outcome;
      if (drive === null) {
        outcome = { notBuilt: true };
      } else {
        try {
          outcome = await drive({ page, sleep, wait });
        } catch (error) {
          outcome = { ok: false, detail: `could not be driven: ${error.message}` };
        }
      }
      await picture(page, `java-dap-${request}`);
      if (outcome.notBuilt) {
        context.say(notBuiltDebugLine(request));
      } else {
        context.say(dapLine({ request, ok: outcome.ok, detail: outcome.detail }));
      }
    }
  } finally {
    child.kill();
  }
}

/** The Loop program of the project folder: it waits until the flag file named by its first argument exists. */
const PROJECT_LOOP_SOURCE = 'package demo.a;\n\npublic class Loop {\n  public static void main(String[] args) throws Exception {\n'
  + '    while (!new java.io.File(args[0]).exists()) { Thread.sleep(200); }\n  }\n}\n';

/** Writes the launch configuration (jawata, launch, demo.a.Loop with the flag path) and the Loop source into the project folder. */
export function writeDebugFiles({ projectFolder, flagPath }) {
  const configDir = join(projectFolder, '.theia');
  mkdirSync(configDir, { recursive: true });
  const launch = { version: '0.2.0', configurations: [{ type: 'jawata', request: 'launch', name: 'Loop', cwd: projectFolder, mainClass: 'demo.a.Loop', args: [flagPath] }] };
  writeFileSync(join(configDir, 'launch.json'), JSON.stringify(launch, null, 2));
  const sourceFolder = join(projectFolder, 'src', 'main', 'java', 'demo', 'a');
  mkdirSync(sourceFolder, { recursive: true });
  writeFileSync(join(sourceFolder, 'Loop.java'), PROJECT_LOOP_SOURCE);
}

/**
 * Starts a debug session in the window: writes .theia/launch.json (one jawata launch configuration for demo.a.Loop, with the flag
 * path as its argument) and the Loop source under src/main/java/demo/a, presses F5 and polls until a session shows or docMs has passed.
 * GUESSES, to be confirmed at the next window run: F5 starts the configuration when the editor or the Debug view has the focus; the
 * engine finds demo.a.Loop in the project model after the file is written; the selector below (.theia-debug-session, or a Pause title
 * or aria-label) is the session's element in the window. The configuration carries the project folder as `cwd` because the engine finds
 * the loaded project by it and takes the classpath from it (a launch with a main class and neither classpath nor folder is refused).
 *
 * @param {{page: object, sleep: function, wait: {settleMs: number, pollMs: number, docMs: number}, projectFolder: string, flagPath: string}} options the window, the wait helper and the folders
 * @returns {Promise<{started: boolean}>} started true when a session shows within docMs, else false
 */
export async function startDebugSession({ page, sleep, wait, projectFolder, flagPath }) {
  writeDebugFiles({ projectFolder, flagPath });
  await sleep(wait.settleMs);
  await sleep(wait.settleMs);
  await page.keyboard.press('F5');
  const until = Date.now() + wait.docMs;
  while (Date.now() < until) {
    const shown = await findControl(page, '^Pause');
    if (shown !== null) return { started: true };
    await sleep(wait.pollMs);
  }
  return { started: false };
}
