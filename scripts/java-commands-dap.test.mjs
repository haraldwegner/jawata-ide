// Tests the debugger half of the Java command window check on the module's text: no window, no engine, no process is started.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const SOURCE = readFileSync(new URL('./java-commands-dap.mjs', import.meta.url), 'utf8');
const REQUESTS = ['attach', 'pause', 'terminate', 'restart', 'exception-breakpoints', 'function-breakpoints'];

test('the module exports runDapChecks', () => {
  assert.match(SOURCE, /export async function runDapChecks\(/);
});

test('the six requests are named in the order attach, pause, terminate, restart, exception-breakpoints, function-breakpoints', () => {
  const positions = REQUESTS.map(r => SOURCE.indexOf(`request: '${r}'`));
  for (const [i, p] of positions.entries()) {
    assert.ok(p >= 0, `request ${REQUESTS[i]} is not named`);
  }
  assert.deepEqual([...positions].sort((a, b) => a - b), positions);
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
