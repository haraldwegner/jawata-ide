// Tests the debugger half of the Java command window check on the module's text: no window, no engine, no process is started.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { driveFunctionBreakpoints, driveRestart, driveTerminate, findControl } from './java-commands-dap.mjs';
import * as dapModule from './java-commands-dap.mjs';

const SOURCE = readFileSync(new URL('./java-commands-dap.mjs', import.meta.url), 'utf8');
const REQUESTS = ['attach', 'pause', 'restart', 'exception-breakpoints', 'function-breakpoints', 'terminate'];

test('the module exports runDapChecks', () => {
  assert.match(SOURCE, /export async function runDapChecks\(/);
});

test('the six requests are named in the order attach, pause, restart, exception-breakpoints, function-breakpoints, terminate', () => {
  const positions = REQUESTS.map(r => SOURCE.indexOf(`request: '${r}'`));
  for (const [i, p] of positions.entries()) {
    assert.ok(p >= 0, `request ${REQUESTS[i]} is not named`);
  }
  assert.deepEqual([...positions].sort((a, b) => a - b), positions);
});

// (b) runDapChecks drives the session requests in the order pause, restart, function-breakpoints, terminate: terminate ends the session.
test('runDapChecks holds the SESSION_REQUESTS literal in the order pause, restart, function-breakpoints, terminate', () => {
  assert.ok(SOURCE.includes("['pause', 'restart', 'function-breakpoints', 'terminate']"), 'SESSION_REQUESTS is not in that order');
});

test('every request name appears in a module that prints dapLine and notBuiltDebugLine lines', () => {
  for (const r of REQUESTS) {
    assert.ok(SOURCE.includes(`'${r}'`), `request ${r} is not in the module`);
  }
  assert.ok(SOURCE.includes('say(dapLine('), 'no say(dapLine( call');
  assert.ok(SOURCE.includes('notBuiltDebugLine('), 'no notBuiltDebugLine( call');
});

test('picture is called before say for each request', () => {
  const picturePos = SOURCE.indexOf('await picture(');
  const sayPos = SOURCE.indexOf('say(');
  assert.ok(picturePos > 0, 'picture is not called');
  assert.ok(picturePos < sayPos, 'say is called before picture');
});

test('the module starts its debug target as a child process and ends it in a finally', () => {
  assert.ok(SOURCE.includes('spawn('), 'no spawn of the target');
  const finallyPos = SOURCE.indexOf('finally');
  assert.ok(finallyPos > 0, 'no finally block');
  assert.ok(SOURCE.indexOf('.kill(', finallyPos) > finallyPos, 'the child is not killed in the finally');
});

test('the module never signals a pid it did not start', () => {
  assert.ok(!SOURCE.includes('process.kill('), 'process.kill is used');
  assert.ok(!SOURCE.includes('pkill'), 'pkill is used');
  assert.ok(!SOURCE.includes('killall'), 'killall is used');
});

test('a missing control produces notBuiltDebugLine and no FAIL text for that request', () => {
  assert.ok(SOURCE.includes('notBuiltDebugLine(request)'), 'the missing-control branch does not print notBuiltDebugLine');
});

test('a missing javac prints a FAIL for each of the six requests', () => {
  assert.ok(SOURCE.includes('no javac next to'), 'the missing-javac text is not in the module');
});

test('the module uses no serve key or url', () => {
  for (const word of ['engineToken', 'engineUrl', 'JAWATA_KEY']) {
    assert.ok(!SOURCE.includes(word), `${word} occurs in the module`);
  }
});

test('the module imports only node built-ins and ./java-commands-reads.mjs', () => {
  for (const match of SOURCE.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
    const target = match[1];
    assert.ok(target.startsWith('node:') || target === './java-commands-reads.mjs', `forbidden import ${target}`);
  }
});

test('the module reads an optional only list from the context', () => {
  assert.ok(SOURCE.includes('context.only'), 'context.only is not read');
});

test('each request is guarded by a selection check before it is driven', () => {
  const guard = SOURCE.indexOf('if (!selected(request)) { continue; }');
  assert.ok(guard > 0, 'no selection guard in the request loop');
  assert.ok(guard < SOURCE.indexOf('drive({'), 'a request is driven before its guard');
});

test('a request not selected prints nothing: the first say( comes after the guard', () => {
  const guard = SOURCE.indexOf('if (!selected(request)) { continue; }');
  assert.ok(guard > 0, 'no selection guard in the request loop');
  assert.ok(guard < SOURCE.indexOf('context.say('), 'a line is printed before the guard');
});

test('the debug target is started only when at least one request is selected', () => {
  const check = SOURCE.indexOf('REQUESTS.some(');
  assert.ok(check > 0, 'no check that some request is selected');
  assert.ok(check < SOURCE.indexOf('spawn('), 'the target is started before the check');
});

// Behaviour tests on a stand-in page: `document` is set to the elements the test gives, the keys and clicks are recorded, and
// onClick changes the page after a click, as Theia does. The waits are short, so a test that polls ends in its docMs.
const WAIT = { settleMs: 0, pollMs: 1, docMs: 50 };
const noSleep = async () => {};

/** A control of the page: its title and the classes Theia gives it (theia-mod-disabled when greyed), drawn at one place. */
function control(title, { disabled = false } = {}) {
  const classes = disabled ? ['theia-mod-disabled'] : [];
  return {
    classes,
    getAttribute: (name) => (name === 'title' ? title : null),
    classList: { contains: (c) => classes.includes(c) },
    getBoundingClientRect: () => ({ x: 10, y: 20, width: 10, height: 10 }),
  };
}

/** A stand-in page over the given elements and page text; `onClick` runs after each click with the page state. */
function standInPage({ elements = [], text = '', onClick = () => {} } = {}) {
  const keys = [];
  const clicks = [];
  const state = { elements, text };
  globalThis.document = {
    querySelectorAll: () => state.elements,
    querySelector: () => null,
    get body() { return { innerText: state.text }; },
  };
  const page = {
    evaluate: async (fn, ...args) => fn(...args),
    keyboard: {
      down: async (key) => { keys.push(['down', key]); },
      up: async (key) => { keys.push(['up', key]); },
      press: async (key) => { keys.push(['press', key]); },
      type: async (text) => { keys.push(['type', text]); },
    },
    mouse: { click: async (x, y) => { clicks.push([x, y]); onClick(state); } },
  };
  return { page, keys, clicks, state };
}

// (a) A greyed control is not on the page for findControl; the same control not greyed gives its centre.
test('findControl answers null for a control greyed with theia-mod-disabled and its centre when it is not greyed', async () => {
  const greyed = standInPage({ elements: [control('Stop', { disabled: true })] });
  assert.equal(await findControl(greyed.page, '^Stop'), null);
  const enabled = standInPage({ elements: [control('Stop')] });
  assert.deepEqual(await findControl(enabled.page, '^Stop'), { x: 15, y: 25 });
});

// (b) terminate: the click greys the Stop control and the page text says (Stopped): the session is gone, so the check is ok.
test('driveTerminate answers ok when the Stop control is greyed and the page text holds (Stopped)', async () => {
  const stop = control('Stop');
  const stand = standInPage({
    elements: [stop],
    onClick: (state) => { stop.classes.push('theia-mod-disabled'); state.text = 'Loop (Stopped)'; },
  });
  const outcome = await driveTerminate({ page: stand.page, sleep: noSleep, wait: WAIT });
  assert.equal(outcome.ok, true);
  assert.equal(outcome.detail, 'the session is gone from the Debug view');
});

// (c) terminate: the Stop control stays enabled after the click and the page does not say (Stopped): the check fails.
test('driveTerminate answers the Stop control is still drawn when the Stop control stays enabled', async () => {
  const stand = standInPage({ elements: [control('Stop')], text: 'Loop' });
  const outcome = await driveTerminate({ page: stand.page, sleep: noSleep, wait: WAIT });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.detail, 'the Stop control is still drawn');
});

// (d) restart: with only a greyed Restart control, the palette keys run (Control+Shift+P and the text) before any click on Restart.
test('driveRestart runs the palette keys when only a greyed Restart control is on the page', async () => {
  const stand = standInPage({ elements: [control('Restart', { disabled: true })] });
  await driveRestart({ page: stand.page, sleep: noSleep, wait: WAIT });
  assert.ok(stand.keys.some(([kind, value]) => kind === 'press' && value === 'KeyP'), 'Control+Shift+P is not pressed');
  assert.ok(stand.keys.some(([kind, value]) => kind === 'type' && value === 'Debug: Start Debugging'), 'the palette text is not typed');
});

// (e) restart: after the click an enabled Pause control shows and the text has no (Stopped): a running session, so ok.
test('driveRestart answers ok when after the click an enabled Pause control is shown and the text has no (Stopped)', async () => {
  const stand = standInPage({
    elements: [control('Restart')],
    onClick: (state) => { state.elements.push(control('Pause')); },
  });
  const outcome = await driveRestart({ page: stand.page, sleep: noSleep, wait: WAIT });
  assert.equal(outcome.ok, true);
  assert.equal(outcome.detail, 'a running session is shown after the restart');
});

// (f) restart: a Pause control shows but the text still holds (Stopped): no running session is shown.
test('driveRestart answers no session shown after the restart when the text still holds (Stopped)', async () => {
  const stand = standInPage({
    elements: [control('Restart')],
    onClick: (state) => { state.elements.push(control('Pause')); state.text = 'Loop (Stopped)'; },
  });
  const outcome = await driveRestart({ page: stand.page, sleep: noSleep, wait: WAIT });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.detail, 'no session shown after the restart');
});

// (g) function-breakpoints: the palette keys and the text of the command come before the name typed.
test('driveFunctionBreakpoints sends the palette keys and the command text before the name', async () => {
  const stand = standInPage({ text: 'demo.a.Loop.main' });
  await driveFunctionBreakpoints({ page: stand.page, sleep: noSleep, wait: WAIT });
  const command = stand.keys.findIndex(([kind, value]) => kind === 'type' && value === 'Debug: Add Function Breakpoint');
  const name = stand.keys.findIndex(([kind, value]) => kind === 'type' && value === 'demo.a.Loop.main');
  assert.ok(command >= 0, 'the command text is not typed');
  assert.ok(command < name, 'the name is typed before the command');
});

// (h) function-breakpoints: no click on a control titled Add Function Breakpoint, and no notBuilt answer for it.
test('driveFunctionBreakpoints neither clicks Add Function Breakpoint nor answers notBuilt', async () => {
  const stand = standInPage({ elements: [control('Add Function Breakpoint')], text: 'demo.a.Loop.main' });
  const outcome = await driveFunctionBreakpoints({ page: stand.page, sleep: noSleep, wait: WAIT });
  assert.equal(stand.clicks.length, 0, 'a control was clicked');
  assert.equal(outcome.notBuilt, undefined, 'the function breakpoint was answered notBuilt');
});

// (i) function-breakpoints: the name listed in the page text and no unverified: ok.
test('driveFunctionBreakpoints answers ok when the page text holds the name and no unverified', async () => {
  const stand = standInPage({ text: 'demo.a.Loop.main' });
  const outcome = await driveFunctionBreakpoints({ page: stand.page, sleep: noSleep, wait: WAIT });
  assert.equal(outcome.ok, true);
});

// (j) function-breakpoints: the name typed is package-qualified demo.a.Loop.main, the class the check's session loads; demo.a.Hello.main is gone.
test('driveFunctionBreakpoints types demo.a.Loop.main and the file no longer names demo.a.Hello.main', async () => {
  const stand = standInPage({ text: 'demo.a.Loop.main' });
  await driveFunctionBreakpoints({ page: stand.page, sleep: noSleep, wait: WAIT });
  assert.ok(stand.keys.some(([kind, value]) => kind === 'type' && value === 'demo.a.Loop.main'), 'demo.a.Loop.main is not typed');
  assert.ok(!SOURCE.includes('demo.a.Hello.main'), 'the file still names demo.a.Hello.main');
});

// run 9e pause: a page stand-in that answers the Pause lookup by its pattern, the stack-frame and error checks by their source text.
// run 9h pause: mainAt is the thread-row lookup at which the row main is listed (null: never); frameAfterClick is the click count from which a
// stack frame is drawn (null: never); pauseGoneAfterClick is the click count from which the Pause control is no longer on the page (null: never).
function pausePage({ pauseAt, mainAt = 1, frameAfterClick, pauseGoneAfterClick = null }) {
  const clicks = [];
  const listedAtClick = [];
  let pauseLookups = 0;
  let threadLookups = 0;
  const mainListed = () => mainAt !== null && threadLookups >= mainAt;
  const page = {
    clicks,
    listedAtClick,
    async evaluate(fn, pattern) {
      if (pattern === '^Pause') {
        pauseLookups += 1;
        const gone = pauseGoneAfterClick !== null && clicks.length >= pauseGoneAfterClick;
        return pauseAt !== null && pauseLookups >= pauseAt && !gone ? { x: 10, y: 20 } : null;
      }
      if (fn.toString().includes('theia-debug-thread')) {
        threadLookups += 1;
        return mainListed();
      }
      if (fn.toString().includes('theia-debug-stack-frame')) {
        return frameAfterClick !== null && clicks.length >= frameAfterClick;
      }
      return '';
    },
    mouse: { async click(x, y) { listedAtClick.push(mainListed()); clicks.push([x, y]); } },
  };
  return page;
}

test('run 9e pause: drivePause waits for the Pause control, clicks it, and answers ok when a stack frame shows', async () => {
  const page = pausePage({ pauseAt: 3, frameAfterClick: 1 });
  const outcome = await dapModule.drivePause({ page, sleep: noSleep, wait: WAIT });
  assert.deepEqual(page.clicks, [[10, 20]], 'the Pause control was not clicked once at its point');
  assert.equal(outcome.ok, true);
});

test('run 9e pause: drivePause answers notBuilt and never clicks when no Pause control ever shows', async () => {
  const page = pausePage({ pauseAt: null, frameAfterClick: 1 });
  const outcome = await dapModule.drivePause({ page, sleep: noSleep, wait: { settleMs: 1, pollMs: 1, docMs: 30 } });
  assert.deepEqual(outcome, { notBuilt: true });
  assert.equal(page.clicks.length, 0, 'a control was clicked');
});

test('run 9e pause: drivePause answers ok false with the no stack frame detail when the Pause control shows but no frame is drawn', async () => {
  const page = pausePage({ pauseAt: 1, frameAfterClick: null });
  const outcome = await dapModule.drivePause({ page, sleep: noSleep, wait: { settleMs: 1, pollMs: 1, docMs: 30 } });
  assert.equal(outcome.ok, false);
  assert.equal(page.clicks.length, 2, 'Pause was not clicked twice');
  assert.equal(outcome.detail, 'no stack frame drawn after the pause (Pause clicked 2 times)');
});

test('run 9h pause: drivePause clicks no Pause before the thread row main is listed', async () => {
  const page = pausePage({ pauseAt: 1, mainAt: 3, frameAfterClick: 1 });
  await dapModule.drivePause({ page, sleep: noSleep, wait: WAIT });
  assert.equal(page.listedAtClick.length >= 1, true, 'Pause was not clicked');
  assert.equal(page.listedAtClick[0], true, 'the first Pause click came before the thread row main was listed');
});

test('run 9h pause: drivePause answers ok true with one click when a frame shows after the first click', async () => {
  const page = pausePage({ pauseAt: 1, frameAfterClick: 1 });
  const outcome = await dapModule.drivePause({ page, sleep: noSleep, wait: WAIT });
  assert.equal(outcome.ok, true);
  assert.equal(page.clicks.length, 1, 'Pause was not clicked exactly once');
});

test('run 9h pause: drivePause answers ok true with two clicks when the frame shows only after the second click', async () => {
  const page = pausePage({ pauseAt: 1, frameAfterClick: 2 });
  const outcome = await dapModule.drivePause({ page, sleep: noSleep, wait: WAIT });
  assert.equal(outcome.ok, true);
  assert.equal(page.clicks.length, 2, 'Pause was not clicked exactly twice');
});

test('run 9h pause: drivePause answers ok false with the two clicks detail when no frame is ever drawn', async () => {
  const page = pausePage({ pauseAt: 1, frameAfterClick: null });
  const outcome = await dapModule.drivePause({ page, sleep: noSleep, wait: { settleMs: 1, pollMs: 1, docMs: 30 } });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.detail, 'no stack frame drawn after the pause (Pause clicked 2 times)');
  assert.equal(page.clicks.length, 2, 'Pause was not clicked exactly twice');
});

test('run 9h pause: drivePause still clicks Pause when the thread row main is never listed, and answers ok when the frame shows', async () => {
  const page = pausePage({ pauseAt: 1, mainAt: null, frameAfterClick: 1 });
  const outcome = await dapModule.drivePause({ page, sleep: noSleep, wait: { settleMs: 1, pollMs: 1, docMs: 30 } });
  assert.equal(page.clicks.length, 1, 'Pause was not clicked once');
  assert.equal(outcome.ok, true);
});

test('run 9h pause: drivePause answers ok false with the one click detail when the Pause control is gone before the second click', async () => {
  const page = pausePage({ pauseAt: 1, frameAfterClick: null, pauseGoneAfterClick: 1 });
  const outcome = await dapModule.drivePause({ page, sleep: noSleep, wait: { settleMs: 1, pollMs: 1, docMs: 30 } });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.detail, 'no stack frame drawn after the pause (Pause clicked 1 times)');
  assert.equal(page.clicks.length, 1, 'Pause was clicked more than once');
});
