// Tests the pure readers of the Java window check on sample values; no window, no process is started.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  languageModeReading,
  javaViewReading,
  serverCountReading,
  noJdtlsReading,
  redhatRefusedReading,
  sprintNameReading,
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
