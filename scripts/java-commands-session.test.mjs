// Pins the debug session start of the Java command window check: the launch configuration, the Loop source, the F5 press and the wait for a session.
// The module is imported dynamically inside the tests, so a missing export fails each test and not the file load.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = readFileSync(new URL('./java-commands-dap.mjs', import.meta.url), 'utf8');
const WAIT = { settleMs: 1, pollMs: 1, docMs: 30 };
const noSleep = async () => {};

// A page stand-in: keyboard records its presses and typing; evaluate answers sessionShown once F5 has been pressed.
function standIn({ sessionShown }) {
  const keys = [];
  return {
    keys,
    async evaluate() {
      return keys.includes('F5') && sessionShown;
    },
    keyboard: {
      async press(key) { keys.push(key); },
      async type(text) { keys.push(`type:${text}`); },
    },
  };
}

// A fresh scratch project folder under /tmp, removed after the test.
async function withProject(run) {
  const projectFolder = mkdtempSync(join('/tmp', 'session-project-'));
  try {
    await run(projectFolder);
  } finally {
    rmSync(projectFolder, { recursive: true, force: true });
  }
}

test('the module exports startDebugSession', async () => {
  const mod = await import('./java-commands-dap.mjs');
  assert.equal(typeof mod.startDebugSession, 'function');
});

test('startDebugSession writes the launch configuration and the Loop source into the project folder', async () => {
  const { startDebugSession } = await import('./java-commands-dap.mjs');
  await withProject(async projectFolder => {
    const flagPath = join(projectFolder, 'flag');
    await startDebugSession({ page: standIn({ sessionShown: false }), sleep: noSleep, wait: WAIT, projectFolder, flagPath });
    const launch = JSON.parse(readFileSync(join(projectFolder, '.theia', 'launch.json'), 'utf8'));
    assert.equal(launch.version, '0.2.0');
    assert.equal(launch.configurations.length, 1);
    const [configuration] = launch.configurations;
    assert.equal(configuration.type, 'jawata');
    assert.equal(configuration.request, 'launch');
    assert.equal(configuration.mainClass, 'demo.a.Loop');
    assert.deepEqual(configuration.args, [flagPath]);
    const source = readFileSync(join(projectFolder, 'src', 'main', 'java', 'demo', 'a', 'Loop.java'), 'utf8');
    assert.equal(source.split('\n')[0], 'package demo.a;');
    assert.ok(source.includes('class Loop'));
  });
});

test('startDebugSession writes a launch configuration whose cwd is the project folder, with the main class and the flag path', async () => {
  const { startDebugSession } = await import('./java-commands-dap.mjs');
  await withProject(async projectFolder => {
    const flagPath = join(projectFolder, 'flag');
    await startDebugSession({ page: standIn({ sessionShown: false }), sleep: noSleep, wait: WAIT, projectFolder, flagPath });
    const launch = JSON.parse(readFileSync(join(projectFolder, '.theia', 'launch.json'), 'utf8'));
    const [configuration] = launch.configurations;
    assert.equal(configuration.cwd, projectFolder);
    assert.equal(configuration.mainClass, 'demo.a.Loop');
    assert.deepEqual(configuration.args, [flagPath]);
  });
});

test('the launch configuration written by startDebugSession keeps type jawata and request launch', async () => {
  const { startDebugSession } = await import('./java-commands-dap.mjs');
  await withProject(async projectFolder => {
    await startDebugSession({ page: standIn({ sessionShown: false }), sleep: noSleep, wait: WAIT, projectFolder, flagPath: join(projectFolder, 'flag') });
    const launch = JSON.parse(readFileSync(join(projectFolder, '.theia', 'launch.json'), 'utf8'));
    const [configuration] = launch.configurations;
    assert.equal(configuration.type, 'jawata');
    assert.equal(configuration.request, 'launch');
  });
});

test('startDebugSession presses F5 once and answers started true when the session shows', async () => {
  const { startDebugSession } = await import('./java-commands-dap.mjs');
  await withProject(async projectFolder => {
    const page = standIn({ sessionShown: true });
    const outcome = await startDebugSession({ page, sleep: noSleep, wait: WAIT, projectFolder, flagPath: join(projectFolder, 'flag') });
    assert.deepEqual(outcome, { started: true });
    assert.equal(page.keys.filter(key => key === 'F5').length, 1);
  });
});

test('startDebugSession answers started false after docMs when no session shows, and never throws', async () => {
  const { startDebugSession } = await import('./java-commands-dap.mjs');
  await withProject(async projectFolder => {
    const outcome = await startDebugSession({ page: standIn({ sessionShown: false }), sleep: noSleep, wait: WAIT, projectFolder, flagPath: join(projectFolder, 'flag') });
    assert.deepEqual(outcome, { started: false });
  });
});

test('the module takes its picture by the request name, not by a point', () => {
  assert.ok(SOURCE.includes('await picture(page, `java-dap-${request}`)'));
  assert.equal(SOURCE.includes('outcome.point ?? { x: 0, y: 0 }'), false);
});

test('runDapChecks starts a session after the child spawn and before the request loop, for the four requests that need one', () => {
  const iSpawn = SOURCE.indexOf('spawn(javaCommand');
  const iStart = SOURCE.indexOf('startDebugSession(', iSpawn);
  const iLoop = SOURCE.indexOf('for (const { request, drive } of REQUESTS)');
  assert.ok(iSpawn > 0, 'the child is spawned');
  assert.ok(iStart > iSpawn, 'startDebugSession( is called after the spawn');
  assert.ok(iLoop > iStart, 'startDebugSession( is called before the request loop');
  assert.ok(SOURCE.includes('no debug session started'), 'the no-session FAIL text is in the module');
});
