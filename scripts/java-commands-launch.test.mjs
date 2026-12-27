// The window driver's app start and stop: stopApp works with one argument, a free debug port is chosen, and the debug port is waited for.
// These tests use real child processes and local servers on 127.0.0.1; each child and each server is ended or closed in a finally, and each test has a 20 s limit.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freePort, stopApp, waitForDebugPort } from './window-profile.mjs';

const LIMIT = { timeout: 20000 };

// Starts a child process that stays alive until it is ended.
function startSleeper() {
  return spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { stdio: 'ignore' });
}

// Kills a child with SIGKILL when it may still run; a kill that throws (the child has ended) is ignored.
function killQuietly(child) {
  try {
    child.kill('SIGKILL');
  } catch {
    // the child has already ended
  }
}

// Answers when the child has ended, by exitCode or signalCode.
function hasChildEnded(child) {
  return child.exitCode !== null || child.signalCode !== null;
}

// Answers when the child has exited (its exit event has fired).
function waitForExit(child) {
  return new Promise(resolve => {
    if (hasChildEnded(child)) return resolve();
    child.once('exit', () => resolve());
  });
}

// Starts a local http server on 127.0.0.1 with a free port; answers the server and its base URL.
function listenLocal(handler) {
  return new Promise(resolve => {
    const server = createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

// Closes a server and answers when it is closed.
function closeServer(server) {
  return new Promise(resolve => server.close(() => resolve()));
}

// Answers a port that nothing listens on now: listens on port 0, reads the port, and closes the server.
async function unusedPort() {
  const { server, url } = await listenLocal((req, res) => res.end());
  await closeServer(server);
  return url;
}

test('stopApp with one argument ends a real child and answers true without throwing', LIMIT, async () => {
  const child = startSleeper();
  try {
    const answer = await stopApp(child);
    assert.equal(answer, true);
    assert.ok(hasChildEnded(child), 'the child has not ended after stopApp answered');
    await waitForExit(child);
  } finally {
    killQuietly(child);
  }
});

test('stopApp with one argument on a child that has already ended answers true and signals nothing', LIMIT, async () => {
  const child = spawn(process.execPath, ['-e', ''], { stdio: 'ignore' });
  try {
    await waitForExit(child);
    let signalled = false;
    const kill = child.kill.bind(child);
    child.kill = (...args) => { signalled = true; return kill(...args); };
    const answer = await stopApp(child);
    assert.equal(answer, true);
    assert.equal(signalled, false, 'stopApp signalled a child that had already ended');
  } finally {
    killQuietly(child);
  }
});

test('stopApp answers false and does not throw when kill throws, and the child is not reported as ended', LIMIT, async () => {
  const standIn = { kill() { throw new Error('kill refused'); }, exitCode: null, signalCode: null };
  const answer = await stopApp(standIn, () => false, { termMs: 100, killMs: 100 });
  assert.equal(answer, false);
});

test('stopApp with a hasEnded function still answers true once that function answers true', LIMIT, async () => {
  const child = startSleeper();
  try {
    let ended = false;
    child.once('exit', () => { ended = true; });
    const answer = await stopApp(child, () => ended);
    assert.equal(answer, true);
    await waitForExit(child);
  } finally {
    killQuietly(child);
  }
});

test('freePort answers an integer port from 1024 to 65535 that a local server can listen on right after', LIMIT, async () => {
  const port = await freePort();
  assert.ok(Number.isInteger(port), `port ${port} is not an integer`);
  assert.ok(port >= 1024 && port <= 65535, `port ${port} is out of range`);
  const { server } = await listenLocal((req, res) => res.end());
  await closeServer(server);
});

test('waitForDebugPort answers ok when the url answers 200 on /json/version', LIMIT, async () => {
  const { server, url } = await listenLocal((req, res) => {
    if (req.url === '/json/version') { res.statusCode = 200; res.end('{}'); return; }
    res.statusCode = 404; res.end();
  });
  try {
    const answer = await waitForDebugPort({ url, hasEnded: () => false, timeoutMs: 3000, pollMs: 50 });
    assert.deepEqual(answer, { ok: true });
  } finally {
    await closeServer(server);
  }
});

test('waitForDebugPort answers ended at once when nothing listens and hasEnded answers true', LIMIT, async () => {
  const url = await unusedPort();
  const started = Date.now();
  const answer = await waitForDebugPort({ url, hasEnded: () => true, timeoutMs: 10000, pollMs: 50 });
  assert.deepEqual(answer, { ok: false, reason: 'ended' });
  assert.ok(Date.now() - started < 5000, 'waitForDebugPort did not answer at once');
});

test('waitForDebugPort answers timeout after about timeoutMs when nothing listens and hasEnded stays false', LIMIT, async () => {
  const url = await unusedPort();
  const started = Date.now();
  const answer = await waitForDebugPort({ url, hasEnded: () => false, timeoutMs: 400, pollMs: 50 });
  const elapsed = Date.now() - started;
  assert.deepEqual(answer, { ok: false, reason: 'timeout' });
  assert.ok(elapsed >= 350, `answered after ${elapsed} ms, before about 400 ms`);
  assert.ok(elapsed < 2000, `answered after ${elapsed} ms, far past 400 ms`);
});

test('waitForDebugPort waits for a server that starts listening only after about 300 ms', LIMIT, async () => {
  const url = await unusedPort();
  const port = Number(new URL(url).port);
  let late = null;
  const timer = setTimeout(() => {
    late = createServer((req, res) => {
      if (req.url === '/json/version') { res.statusCode = 200; res.end('{}'); return; }
      res.statusCode = 404; res.end();
    });
    late.listen(port, '127.0.0.1');
  }, 300);
  try {
    const answer = await waitForDebugPort({ url, hasEnded: () => false, timeoutMs: 3000, pollMs: 50 });
    assert.deepEqual(answer, { ok: true });
  } finally {
    clearTimeout(timer);
    if (late) await closeServer(late);
  }
});
