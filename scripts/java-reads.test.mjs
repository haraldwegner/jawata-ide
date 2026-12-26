// Tests the pure readers of the Java window check on sample values; no window, no process is started.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  languageModeReading,
  javaViewReading,
  serverCountReading,
  noJdtlsReading,
  redhatRefusedReading,
  sprintNameReading,
  javaServerSettings,
  standInLauncherSource,
  editorOpenReading,
} from './java-reads.mjs';

test('java-language: Plain Text fails and Java passes', () => {
  assert.match(languageModeReading({ mode: 'Plain Text' }), /^READ java-language: FAIL .*Plain Text/);
  assert.equal(languageModeReading({ mode: 'Java' }), 'READ java-language: ok');
});

test('java-view: a view with Java Projects passes, one without fails', () => {
  assert.equal(javaViewReading({ parts: ['Explorer', 'Java Projects'] }), 'READ java-view: ok');
  assert.match(javaViewReading({ parts: ['Explorer'] }), /^READ java-view: FAIL /);
});

test('java-one-server: two marked lines fail naming 2, one passes, none fails naming 0', () => {
  const marker = 'jawata-mcp';
  const two = 'node jawata-mcp --a\njawata-mcp --b\nbash\n';
  const one = 'node jawata-mcp --a\nbash\n';
  const none = 'bash\nsleep 1\n';
  assert.match(serverCountReading({ processList: two, engineMarker: marker }), /FAIL .*\b2\b/);
  assert.equal(serverCountReading({ processList: one, engineMarker: marker }), 'READ java-one-server: ok');
  assert.match(serverCountReading({ processList: none, engineMarker: marker }), /FAIL .*\b0\b/);
});

test('java-no-jdtls: a jdtls command line fails, a list without one passes', () => {
  const withJdtls = 'bash\n/usr/lib/jvm/bin/java org.eclipse.jdt.ls.core\n';
  assert.match(noJdtlsReading({ processList: withJdtls }), /^READ java-no-jdtls: FAIL /);
  assert.equal(noJdtlsReading({ processList: 'bash\nnode jawata-mcp\n' }), 'READ java-no-jdtls: ok');
});

test('java-redhat-refused: an empty deployment is not a pass (control); only redhat.java present fails', () => {
  const dropped = 'redhat.java';
  assert.match(redhatRefusedReading({ deployedIds: [], droppedFolderId: dropped }), /^READ java-redhat-refused: FAIL /);
  assert.equal(
    redhatRefusedReading({ deployedIds: ['jawata.jawata-java'], droppedFolderId: dropped }),
    'READ java-redhat-refused: ok',
  );
  assert.match(
    redhatRefusedReading({ deployedIds: ['redhat.java', 'jawata.jawata-java'], droppedFolderId: dropped }),
    /^READ java-redhat-refused: FAIL /,
  );
});

test('java-sprint-name: only Jawata Project Manager fails', () => {
  assert.match(sprintNameReading({ parts: ['Jawata Project Manager'] }), /^READ java-sprint-name: FAIL /);
  assert.equal(
    sprintNameReading({ parts: ['Jawata Sprint Manager'] }),
    'READ java-sprint-name: ok',
  );
});

test('editorOpenReading: a missing Hello.java tab fails naming the tabs it has', () => {
  assert.equal(
    editorOpenReading({ tabLabels: ['Welcome'], fileName: 'Hello.java' }),
    'READ java-language: FAIL the editor tab "Hello.java" did not open, the editor tabs are ["Welcome"]',
  );
});

test('editorOpenReading: a tab labelled Hello.java with spaces around it is found, so it answers null', () => {
  assert.equal(editorOpenReading({ tabLabels: ['Welcome', ' Hello.java '], fileName: 'Hello.java' }), null);
});

test('editorOpenReading: no tabs at all fails with an empty tab list', () => {
  assert.equal(
    editorOpenReading({ tabLabels: [], fileName: 'Hello.java' }),
    'READ java-language: FAIL the editor tab "Hello.java" did not open, the editor tabs are []',
  );
});

test('editorOpenReading: a tab only containing the name, like Hello.java.bak, is not the file (no substring match)', () => {
  assert.equal(
    editorOpenReading({ tabLabels: ['Hello.java.bak'], fileName: 'Hello.java' }),
    'READ java-language: FAIL the editor tab "Hello.java" did not open, the editor tabs are ["Hello.java.bak"]',
  );
});

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Reads one framed message (Content-Length header, blank line, JSON body) from a stream; the bodies are ASCII.
function readFrame(stream) {
  return new Promise((resolve) => {
    let buffer = '';
    const onData = (chunk) => {
      buffer += chunk.toString('utf8');
      const head = buffer.indexOf('\r\n\r\n');
      if (head === -1) return;
      const length = Number(/Content-Length: (\d+)/i.exec(buffer.slice(0, head))[1]);
      if (buffer.length < head + 4 + length) return;
      stream.off('data', onData);
      resolve(JSON.parse(buffer.slice(head + 4, head + 4 + length)));
    };
    stream.on('data', onData);
  });
}

test('javaServerSettings names the launcher as the server command with the --lsp argument', () => {
  assert.deepEqual(javaServerSettings('/x/jawata-mcp'), {
    'jawataJava.server': { command: '/x/jawata-mcp', args: ['--lsp'] },
  });
});

test('standInLauncherSource starts with a shebang naming the node path, then a newline', () => {
  assert.ok(standInLauncherSource('/usr/bin/node').startsWith('#!/usr/bin/node\n'));
});

test('scripts/java-check.mjs opens Hello.java through File > Open File with the pop-up helpers, not by a double-click', () => {
  const text = readFileSync(new URL('./java-check.mjs', import.meta.url), 'utf8');
  for (const name of ['Open File', '.theia-LocationInputToggle', 'page.focus(', 'treeRowIn', 'acceptButtonIn', 'dialogClosed', 'DIAG editor-tabs']) {
    assert.ok(text.includes(name), `the driver does not contain ${name}`);
  }
  assert.ok(!text.includes('clickCount'), 'the driver still double-clicks with clickCount');
  assert.ok(!text.includes('findExplorerNode'), 'the driver still finds the explorer node to double-click');
});

test('the stand-in launcher answers initialize with a result, stays running while its input is open, and exits 0 when it ends', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'java-reads-launcher-'));
  const file = join(dir, 'jawata-mcp');
  writeFileSync(file, standInLauncherSource(process.execPath));
  const child = spawn(process.execPath, [file], { stdio: ['pipe', 'pipe', 'inherit'] });
  const ended = { done: false, code: null };
  child.on('exit', (code) => {
    ended.done = true;
    ended.code = code;
  });
  try {
    const body = JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'initialize', params: {} });
    child.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
    const reply = await readFrame(child.stdout);
    assert.equal(reply.id, 7, 'the reply does not carry the request id');
    assert.equal(typeof reply.result.capabilities, 'object', 'the reply has no result.capabilities object');
    await delay(200);
    assert.equal(ended.done, false, 'the stand-in ended while its input was open');
    child.stdin.end();
    while (!ended.done) await delay(50);
    assert.equal(ended.code, 0, 'the stand-in did not exit with code 0');
  } finally {
    child.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});
