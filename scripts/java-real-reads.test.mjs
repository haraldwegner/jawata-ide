// Tests the pure readers of the real-engine Java window check (scripts/java-real-reads.mjs) on samples: each reader has an ok sample and a FAIL sample.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { realServerReading, realNoJdtlsReading, realColoursReading, realDebugReading } from './java-real-reads.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const JAR = '/tmp/28l-mcp-s6b/build/dist/target/dist/jawata.jar';
const JAVA_LINE = `/usr/bin/java -jar ${JAR} --lsp`;

test('realServerReading: one Java runtime line naming the engine jar reads ok, among other lines', () => {
  const processList = ['/bin/bash -c something', JAVA_LINE, '/usr/bin/node /opt/other.js'].join('\n');
  assert.equal(realServerReading({ processList, engineJar: JAR }), 'READ java-real-one-server: ok');
});

test('realServerReading: no process naming the engine jar fails with 0 processes', () => {
  const processList = ['/bin/bash -c something', '/usr/bin/node /opt/other.js'].join('\n');
  assert.equal(realServerReading({ processList, engineJar: JAR }), `READ java-real-one-server: FAIL 0 processes name the engine jar ${JAR}`);
});

test('realServerReading: two Java runtime lines naming the engine jar fail with 2 processes', () => {
  const processList = [JAVA_LINE, JAVA_LINE].join('\n');
  assert.equal(realServerReading({ processList, engineJar: JAR }), `READ java-real-one-server: FAIL 2 processes name the engine jar ${JAR}`);
});

test('realServerReading: the check\'s own ps line and a non-Java line that mentions the jar path are not counted', () => {
  const processList = [JAVA_LINE, `ps -eo args --grep ${JAR}`, `less ${JAR}`].join('\n');
  assert.equal(realServerReading({ processList, engineJar: JAR }), 'READ java-real-one-server: ok');
});

test('realNoJdtlsReading: a list without jdtls reads ok', () => {
  assert.equal(realNoJdtlsReading({ processList: JAVA_LINE }), 'READ java-real-no-jdtls: ok');
});

test('realNoJdtlsReading: a line naming org.eclipse.jdt.ls.core fails with that line', () => {
  const line = '/usr/bin/java org.eclipse.jdt.ls.core.internal.Main';
  assert.equal(realNoJdtlsReading({ processList: line }), `READ java-real-no-jdtls: FAIL ${line}`);
});

test('realNoJdtlsReading: JDTLS in another case fails', () => {
  assert.match(realNoJdtlsReading({ processList: '/opt/JDTLS/bin/start' }), /^READ java-real-no-jdtls: FAIL /);
});

test('realColoursReading: Hello and args in different colours read ok', () => {
  const tokenColours = [{ text: 'public', colour: 'rgb(0, 0, 255)' }, { text: 'Hello', colour: 'rgb(38, 127, 153)' }, { text: 'args', colour: 'rgb(0, 0, 0)' }];
  assert.equal(realColoursReading({ tokenColours }), 'READ java-real-colours: ok');
});

test('realColoursReading: Hello and args in the same colour fail with the colours read', () => {
  const tokenColours = [{ text: 'Hello', colour: 'rgb(0, 0, 0)' }, { text: 'args', colour: 'rgb(0, 0, 0)' }];
  assert.match(realColoursReading({ tokenColours }), /^READ java-real-colours: FAIL /);
});

test('realColoursReading: a missing token fails', () => {
  assert.match(realColoursReading({ tokenColours: [{ text: 'Hello', colour: 'rgb(1, 1, 1)' }] }), /^READ java-real-colours: FAIL /);
  assert.match(realColoursReading({ tokenColours: [{ text: 'args', colour: 'rgb(1, 1, 1)' }] }), /^READ java-real-colours: FAIL /);
});

test('realDebugReading: stopped with frame text Hello.main(Hello.java:3) reads ok', () => {
  assert.equal(realDebugReading({ stopped: true, frameText: 'Hello.main(Hello.java:3)' }), 'READ java-real-debug: ok');
});

test('realDebugReading: not stopped fails', () => {
  assert.match(realDebugReading({ stopped: false, frameText: 'Hello.main(Hello.java:3)' }), /^READ java-real-debug: FAIL /);
});

test('realDebugReading: a frame text that does not name Hello fails', () => {
  assert.match(realDebugReading({ stopped: true, frameText: 'Other.run(Other.java:9)' }), /^READ java-real-debug: FAIL /);
});

test('java-real-check.mjs names the readers, the launch helpers and the engine jar variable, and not the stand-in launcher', () => {
  const source = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  for (const name of ['JAWATA_ENGINE_JAR', 'realServerReading', 'realNoJdtlsReading', 'realColoursReading', 'realDebugReading', 'stopApp', 'assertNoRealAgent', 'makeStandInPath']) {
    assert.ok(source.includes(name), `java-real-check.mjs does not name ${name}`);
  }
  assert.ok(!source.includes('standInLauncherSource'), 'java-real-check.mjs still names the stand-in launcher');
});
