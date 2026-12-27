// The pre-flight gate of the Java window check: the serve file, the engine bridge, and the app log lines naming the Java server.
// Every secret here is a stand-in string; the real serve file is never read.
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bridgeGate, serveGate, serverFailureLines, startBridgeOf } from './java-commands-preflight.mjs';
import { lspInitializeBytes } from './java-real-reads.mjs';

const NOW = 1_000_000_000;
const TOKEN = 'stand-in-token';
const SENTENCE = 'The jawata engine at http://127.0.0.1:1 does not answer; start the jawata studio, which starts it, then connect again.';

test('serveGate of a missing serve file is not ok and names the file', () => {
  const g = serveGate({ exists: false, mtimeMs: 0, nowMs: NOW, text: '' });
  assert.equal(g.ok, false);
  assert.ok(g.line.startsWith('FAIL java-commands-check: '), g.line);
  assert.ok(g.line.includes('/tmp/c4-live/serve.json'), g.line);
});

test('serveGate of a file 601 seconds old is not ok and names the age', () => {
  const g = serveGate({ exists: true, mtimeMs: NOW - 601_000, nowMs: NOW, text: '{}' });
  assert.equal(g.ok, false);
  assert.ok(g.line.includes('601 s old'), g.line);
});

test('serveGate of a fresh file whose text is not JSON is not ok and names no running engine', () => {
  const g = serveGate({ exists: true, mtimeMs: NOW - 1000, nowMs: NOW, text: 'not json' });
  assert.equal(g.ok, false);
  assert.ok(g.line.startsWith('FAIL java-commands-check: no running engine: '), g.line);
});

test('serveGate of a fresh readable file is ok, and its line holds neither the url nor the token', () => {
  const text = JSON.stringify({ engineUrl: 'http://127.0.0.1:34853', engineToken: TOKEN });
  const g = serveGate({ exists: true, mtimeMs: NOW - 1000, nowMs: NOW, text });
  assert.equal(g.ok, true);
  assert.equal(g.line, 'java-commands-check: the serve file is fresh and readable');
  assert.ok(!g.line.includes('127.0.0.1'), g.line);
  assert.ok(!g.line.includes(TOKEN), g.line);
});

/** A stand-in bridge: its stderr text, its exit code, and a count of end calls. */
function standInBridge({ stderr = '', exit = null, stderrThrows = false }) {
  const bridge = {
    ended: 0,
    stderrText() {
      if (stderrThrows) throw new Error('boom');
      return stderr;
    },
    exitCode: () => exit,
    end() { bridge.ended++; },
  };
  return bridge;
}

test('bridgeGate with a bridge that does not answer is not ok, names the sentence, and ends the bridge once', async () => {
  const bridge = standInBridge({ stderr: SENTENCE, exit: 3 });
  const slept = [];
  const g = await bridgeGate({ startBridge: () => bridge, waitMs: 500, sleep: async ms => slept.push(ms), secrets: [] });
  assert.equal(g.ok, false);
  assert.ok(g.line.startsWith('FAIL java-commands-check: the engine does not answer: '), g.line);
  assert.ok(g.line.includes(SENTENCE), g.line);
  assert.equal(bridge.ended, 1);
  assert.deepEqual(slept, [500]);
});

test('bridgeGate shows the token as <redacted> and never the token itself', async () => {
  const bridge = standInBridge({ stderr: `${SENTENCE} key ${TOKEN}`, exit: 3 });
  const g = await bridgeGate({ startBridge: () => bridge, waitMs: 1, sleep: async () => {}, secrets: [TOKEN] });
  assert.equal(g.ok, false);
  assert.ok(g.line.includes('<redacted>'), g.line);
  assert.ok(!g.line.includes(TOKEN), g.line);
});

test('bridgeGate with empty stderr and no exit code is ok', async () => {
  const bridge = standInBridge({ stderr: '', exit: null });
  const g = await bridgeGate({ startBridge: () => bridge, waitMs: 1, sleep: async () => {}, secrets: [] });
  assert.equal(g.ok, true);
  assert.equal(g.line, 'java-commands-check: the engine bridge answered');
  assert.equal(bridge.ended, 1);
});

test('bridgeGate ends the bridge once and still propagates the error when stderrText throws', async () => {
  const bridge = standInBridge({ stderrThrows: true });
  await assert.rejects(
    bridgeGate({ startBridge: () => bridge, waitMs: 1, sleep: async () => {}, secrets: [] }),
    /boom/,
  );
  assert.equal(bridge.ended, 1);
});

test('startBridgeOf starts java -jar jar --lsp with the serve address and key, sends the initialize bytes, and never kills', async () => {
  const calls = [];
  const written = [];
  let ended = 0;
  const child = new EventEmitter();
  child.stdin = new EventEmitter();
  child.stdin.write = b => written.push(Buffer.from(b));
  child.stdin.end = () => { ended++; };
  child.stderr = new EventEmitter();
  child.kill = () => { throw new Error('kill must not be called'); };
  const spawn = (cmd, args, options) => {
    calls.push({ cmd, args, options });
    return child;
  };
  const serve = { engineUrl: 'http://127.0.0.1:34853', engineToken: TOKEN };
  const bridge = startBridgeOf({ spawn, javaCommand: 'java', engineJar: '/stand/in.jar', serve });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].cmd, 'java');
  assert.deepEqual(calls[0].args, ['-jar', '/stand/in.jar', '--lsp']);
  assert.equal(calls[0].options.env.JAWATA_URL, serve.engineUrl);
  assert.equal(calls[0].options.env.JAWATA_KEY, serve.engineToken);
  assert.deepEqual(Buffer.concat(written), lspInitializeBytes());

  child.stderr.emit('data', Buffer.from('some stderr'));
  child.emit('error', new Error('spawn failed'));
  child.emit('exit', 3, null);
  assert.ok(bridge.stderrText().includes('some stderr'), bridge.stderrText());
  assert.ok(bridge.stderrText().includes('spawn failed'), bridge.stderrText());
  assert.equal(bridge.exitCode(), 3);

  bridge.end();
  assert.equal(ended, 1);
});

test('serverFailureLines keeps the two matching lines in order, prefixed, with the token redacted', () => {
  const log = [
    'starting up',
    `Activating plugin 'jawata Java' failed: token ${TOKEN}`,
    'plain line',
    'the language server crashed',
  ].join('\n');
  const lines = serverFailureLines(log, [TOKEN]);
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('SERVER LOG: Activating plugin'), lines[0]);
  assert.ok(lines[0].includes('<redacted>'), lines[0]);
  assert.ok(!lines[0].includes(TOKEN), lines[0]);
  assert.ok(lines[1].startsWith('SERVER LOG: the language server crashed'), lines[1]);
});

test('serverFailureLines of a 30-line matching log answers 12 lines', () => {
  const log = Array.from({ length: 30 }, (_, i) => `does not answer ${i}`).join('\n');
  assert.equal(serverFailureLines(log, []).length, 12);
});

test('serverFailureLines of a log with no match answers an empty array', () => {
  assert.deepEqual(serverFailureLines('nothing here\nor here', []), []);
});

test('serverFailureLines cuts a 500-character line to the prefix plus 300 characters', () => {
  const line = 'jawata Java ' + 'x'.repeat(488);
  assert.equal(line.length, 500);
  const [out] = serverFailureLines(line, []);
  assert.equal(out.length, 'SERVER LOG: '.length + 300);
});
