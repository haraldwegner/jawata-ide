// Tests the pure readers of the real-engine Java window check (scripts/java-real-reads.mjs) on samples: each reader has an ok sample and a FAIL sample.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { realServerReading, realNoJdtlsReading, realColoursReading, realDebugReading, javaProgramPath, realServerSettings, serveReading, redactedLines, serveFreshReading, bridgeReading, lspInitializeBytes } from './java-real-reads.mjs';

import * as reads from './java-real-reads.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const JAR = '/tmp/28l-mcp-s6b/build/dist/target/dist/jawata.jar';
const JAVA_LINE = `/usr/bin/java -jar ${JAR} --lsp`;

test('realServerReading: one Java runtime line naming the engine jar reads ok, among other lines', () => {
  const processList = ['/bin/bash -c something', JAVA_LINE, '/usr/bin/node /opt/other.js'].join('\n');
  assert.equal(realServerReading({ processList, engineJar: JAR }), 'READ java-real-one-server: ok');
});

test('realServerReading: no process naming the engine jar fails with 0 processes', () => {
  const processList = ['/bin/bash -c something', '/usr/bin/node /opt/other.js'].join('\n');
  assert.equal(realServerReading({ processList, engineJar: JAR }), `READ java-real-one-server: FAIL 0 processes name the engine jar ${JAR} as the bridge (--lsp)`);
});

test('realServerReading: two Java runtime lines naming the engine jar fail with 2 processes', () => {
  const processList = [JAVA_LINE, JAVA_LINE].join('\n');
  assert.equal(realServerReading({ processList, engineJar: JAR }), `READ java-real-one-server: FAIL 2 processes name the engine jar ${JAR} as the bridge (--lsp)`);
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

// C5f debug: a thread row with `Paused on Breakpoint` (Theia's theia-debug-thread status, debug-thread.js line 214) is a stop, and its frame row is the frame text.
test('C5f debug: a thread PAUSED ON BREAKPOINT and a frame Hello.main Hello.java 3:1 give stopped true and that frame text', () => {
  const r = reads.debugStopReading({ threadTexts: ['main PAUSED ON BREAKPOINT'], frameTexts: ['Hello.main Hello.java 3:1'] });
  assert.equal(r.stopped, true);
  assert.equal(r.frameText, 'Hello.main Hello.java 3:1');
});

test('C5f debug: a thread text mainPaused on Breakpoint, as textContent reads it, is a stop too', () => {
  const r = reads.debugStopReading({ threadTexts: ['mainPaused on Breakpoint'], frameTexts: ['Hello.main Hello.java 3:1'] });
  assert.equal(r.stopped, true);
});

test('C5f debug: a thread that is running is not a stop, whatever the frames are', () => {
  const r = reads.debugStopReading({ threadTexts: ['main RUNNING'], frameTexts: ['Hello.main Hello.java 3:1'] });
  assert.equal(r.stopped, false);
});

test('C5f debug: with no frame rows the frame text is the empty text', () => {
  const r = reads.debugStopReading({ threadTexts: ['main PAUSED ON BREAKPOINT'], frameTexts: [] });
  assert.equal(r.stopped, true);
  assert.equal(r.frameText, '');
});

test('C5f debug: with no Hello frame the frame text is the first frame row', () => {
  const r = reads.debugStopReading({ threadTexts: ['main PAUSED ON BREAKPOINT'], frameTexts: ['Other.run Other.java 9:1', 'Other.main Other.java 4:1'] });
  assert.equal(r.frameText, 'Other.run Other.java 9:1');
});

test('C5f debug: the result of the paused Hello frame passed to realDebugReading reads ok', () => {
  const r = reads.debugStopReading({ threadTexts: ['main PAUSED ON BREAKPOINT'], frameTexts: ['Hello.main Hello.java 3:1'] });
  assert.equal(realDebugReading({ stopped: r.stopped, frameText: r.frameText }), 'READ java-real-debug: ok');
});

test('C5f debug: the driver names debugStopReading, .theia-debug-thread and .theia-debug-stack-frame, and no longer debug-top-stack-frame', () => {
  const source = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  for (const name of ['debugStopReading', '.theia-debug-thread', '.theia-debug-stack-frame']) {
    assert.ok(source.includes(name), `the driver does not name ${name}`);
  }
  assert.equal(source.includes('debug-top-stack-frame'), false, 'the driver still names debug-top-stack-frame');
});

test('java-real-check.mjs names the readers, the launch helpers and the engine jar variable, and not the stand-in launcher', () => {
  const source = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  for (const name of ['JAWATA_ENGINE_JAR', 'realServerReading', 'realNoJdtlsReading', 'realColoursReading', 'realDebugReading', 'stopApp', 'assertNoRealAgent', 'makeStandInPath']) {
    assert.ok(source.includes(name), `java-real-check.mjs does not name ${name}`);
  }
  assert.ok(!source.includes('standInLauncherSource'), 'java-real-check.mjs still names the stand-in launcher');
});

test('realServerReading: a Java runtime line with an absolute java path naming the engine jar reads ok', () => {
  const processList = '/usr/lib/jvm/jdk-21/bin/java -jar /x/jawata.jar --lsp';
  assert.equal(realServerReading({ processList, engineJar: '/x/jawata.jar' }), 'READ java-real-one-server: ok');
});

test('javaProgramPath: the java of JAVA_HOME is taken when that file exists, even when PATH holds another java', () => {
  const exists = (p) => p === '/opt/jdk/bin/java' || p === '/usr/bin/java';
  assert.equal(javaProgramPath({ javaHome: '/opt/jdk', pathText: '/usr/bin', exists }), '/opt/jdk/bin/java');
});

test('javaProgramPath: with no JAVA_HOME the first PATH folder holding a java file is taken', () => {
  const exists = (p) => p === '/usr/bin/java';
  assert.equal(javaProgramPath({ javaHome: '', pathText: '/usr/local/bin:/usr/bin', exists }), '/usr/bin/java');
});

test('javaProgramPath: when no java exists the answer is null', () => {
  assert.equal(javaProgramPath({ javaHome: '/opt/jdk', pathText: '/usr/bin', exists: () => false }), null);
});

test('realServerSettings: the command is the given java path, the args are -jar, the jar and --lsp, and the env carries the serve values', () => {
  assert.deepEqual(realServerSettings('/x/jawata.jar', '/usr/bin/java', { engineUrl: 'http://127.0.0.1:41111', engineToken: 'stand-in-token' }), {
    'jawataJava.server': {
      command: '/usr/bin/java',
      args: ['-jar', '/x/jawata.jar', '--lsp'],
      env: { JAWATA_URL: 'http://127.0.0.1:41111', JAWATA_KEY: 'stand-in-token' },
    },
  });
});

test('realServerSettings: the args carry no --url, no --key and no token', () => {
  const server = realServerSettings('/x/jawata.jar', '/usr/bin/java', { engineUrl: 'http://127.0.0.1:41111', engineToken: 'stand-in-token' })['jawataJava.server'];
  assert.ok(!server.args.includes('--url') && !server.args.includes('--key'));
  assert.ok(!server.args.join(' ').includes('stand-in-token'));
});

test('serveReading: a serve file with engineUrl and engineToken reads ok with exactly those two values', () => {
  const text = JSON.stringify({ engineUrl: 'http://127.0.0.1:41111', engineToken: 'stand-in-token', enginePid: 7 });
  assert.deepEqual(serveReading(text), { ok: true, engineUrl: 'http://127.0.0.1:41111', engineToken: 'stand-in-token' });
});

test('serveReading: an engineUrl with the /screens path reads ok with the origin only', () => {
  const text = JSON.stringify({ engineUrl: 'http://127.0.0.1:41111/screens', engineToken: 'stand-in-token' });
  assert.deepEqual(serveReading(text), { ok: true, engineUrl: 'http://127.0.0.1:41111', engineToken: 'stand-in-token' });
});

test('serveReading: an engineUrl that is already the origin reads ok and unchanged', () => {
  const text = JSON.stringify({ engineUrl: 'http://127.0.0.1:41111', engineToken: 'stand-in-token' });
  assert.deepEqual(serveReading(text), { ok: true, engineUrl: 'http://127.0.0.1:41111', engineToken: 'stand-in-token' });
});

test('serveReading: an engineUrl with a trailing slash reads ok with the origin only', () => {
  const text = JSON.stringify({ engineUrl: 'http://127.0.0.1:41111/', engineToken: 'stand-in-token' });
  assert.deepEqual(serveReading(text), { ok: true, engineUrl: 'http://127.0.0.1:41111', engineToken: 'stand-in-token' });
});

test('serveReading: an engineUrl that is not an address reads not ok, naming engineUrl', () => {
  const result = serveReading(JSON.stringify({ engineUrl: 'not an address', engineToken: 'stand-in-token' }));
  assert.equal(result.ok, false);
  assert.match(result.why, /engineUrl/);
  assert.doesNotMatch(result.why, /stand-in-token/);
});

test('fileOpenReading: a tab labelled Hello.java reads ok', () => {
  assert.equal(reads.fileOpenReading({ tabLabels: ['Welcome', 'Hello.java'], fileName: 'Hello.java' }), 'READ java-real-file-open: ok');
});

test('fileOpenReading: only a Welcome tab reads FAIL and names the tab list', () => {
  const line = reads.fileOpenReading({ tabLabels: ['Welcome'], fileName: 'Hello.java' });
  assert.ok(line.startsWith('READ java-real-file-open: FAIL'), line);
  assert.ok(line.includes('Welcome'), line);
});

test('fileOpenReading: a tab that only contains the file name does not count', () => {
  const line = reads.fileOpenReading({ tabLabels: ['Hello.java.bak'], fileName: 'Hello.java' });
  assert.ok(line.startsWith('READ java-real-file-open: FAIL'), line);
});

test('notRunLine: names the point and says the file was not open', () => {
  assert.equal(reads.notRunLine('java-real-colours'), 'NOT RUN: java-real-colours (file not open)');
});

// C5e g1: the margin of the editor line holds a breakpoint glyph when a class attribute has the whole token codicon-debug-breakpoint.
test('C5e g1: breakpointMarginReading of a cgmr codicon codicon-debug-breakpoint glyph on line 3 is ok with the ok line', () => {
  const r = reads.breakpointMarginReading({ marginClasses: ['cgmr codicon codicon-debug-breakpoint'], line: 3 });
  assert.equal(r.ok, true);
  assert.equal(r.line, 'READ java-real-breakpoint: ok line 3');
});

test('C5e g1: the conditional and the log variants of the breakpoint glyph are also ok', () => {
  assert.equal(reads.breakpointMarginReading({ marginClasses: ['cgmr codicon codicon-debug-breakpoint-conditional'], line: 3 }).ok, true);
  assert.equal(reads.breakpointMarginReading({ marginClasses: ['cgmr codicon codicon-debug-breakpoint-log'], line: 3 }).ok, true);
});

test('C5e g1: the hover hint alone is not a breakpoint: FAIL, and the FAIL line names the hint class', () => {
  const r = reads.breakpointMarginReading({ marginClasses: ['cgmr codicon codicon-debug-hint'], line: 3 });
  assert.equal(r.ok, false);
  assert.ok(r.line.includes('codicon-debug-hint'), r.line);
});

test('C5e g1: an empty margin is FAIL and its FAIL line says (none) for the classes', () => {
  const r = reads.breakpointMarginReading({ marginClasses: [], line: 3 });
  assert.equal(r.ok, false);
  assert.ok(r.line.endsWith('classes: (none)'), r.line);
});

test('C5e g1: the unsupported glyph alone is FAIL: its token is not the whole codicon-debug-breakpoint', () => {
  assert.equal(reads.breakpointMarginReading({ marginClasses: ['cgmr codicon codicon-debug-breakpoint-unsupported'], line: 3 }).ok, false);
});

test('C5e g1: a token that only contains the letters of codicon-debug-breakpoint is FAIL', () => {
  assert.equal(reads.breakpointMarginReading({ marginClasses: ['codicon-debug-breakpoint-x-y-z-not-a-variant'], line: 3 }).ok, false);
});

test('C5e g1: the FAIL line is cut at 400 characters', () => {
  const r = reads.breakpointMarginReading({ marginClasses: Array(40).fill('cgmr codicon codicon-debug-hint'), line: 3 });
  assert.equal(r.ok, false);
  assert.equal(r.line.length, 400);
});

test('C5d f2: notRunBecauseLine gives the NOT RUN line with its reason', () => {
  assert.equal(reads.notRunBecauseLine('java-real-debug', 'no breakpoint'), 'NOT RUN: java-real-debug (no breakpoint)');
});

test('C5e g1: the driver names breakpointMarginReading and F9, and no longer names Control+Shift+D or debug:breakpoints', () => {
  const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'java-real-check.mjs'), 'utf8');
  for (const name of ['breakpointMarginReading', "'F9'"]) {
    assert.ok(text.includes(name), `the driver does not name ${name}`);
  }
  for (const name of ['Control+Shift+D', 'debug:breakpoints']) {
    assert.equal(text.includes(name), false, `the driver still names ${name}`);
  }
});

test("C5d f2: the driver presses F9 before it presses F5", () => {
  const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'java-real-check.mjs'), 'utf8');
  const f9 = text.indexOf("press('F9')");
  const f5 = text.indexOf("press('F5')");
  assert.ok(f9 >= 0, 'no F9 press in the driver');
  assert.ok(f5 > f9, 'the F5 press does not follow the F9 press');
});

test('C5d f2: the debug point no longer clicks the gutter', () => {
  const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'java-real-check.mjs'), 'utf8');
  assert.ok(!text.includes('page.mouse.click(gutter'), 'the gutter click is still in the driver');
});

test('C5e g1: the F9 press comes before the margin reading, the F5 press comes after it, and the text between names no breakpoint', () => {
  const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'java-real-check.mjs'), 'utf8');
  const f9 = text.indexOf("press('F9')");
  const reading = text.indexOf('breakpointMarginReading({');
  const f5 = text.indexOf("press('F5')");
  assert.ok(f9 >= 0 && reading > f9, 'the margin reading does not follow the F9 press');
  assert.ok(f5 > reading, 'the F5 press does not follow the margin reading');
  assert.ok(text.slice(reading, f5).includes('no breakpoint'), 'the text between the margin reading and the F5 press names no breakpoint branch');
});

test('java-real-check.mjs opens Hello.java by openFileThroughPopUp and reads fileOpenReading before the colours point', () => {
  const text = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  assert.ok(text.includes('openFileThroughPopUp('), 'the driver does not open Hello.java through the Open pop-up');
  assert.ok(text.includes('fileOpenReading('), 'the driver does not read the file-open line');
  assert.ok(text.indexOf('fileOpenReading(') < text.indexOf("point(results, 'java-real-colours'"), 'the file-open line comes after the colours point');
});

test('java-real-check.mjs no longer double-clicks the explorer row', () => {
  const text = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  assert.ok(!text.includes("clickText(page, '.theia-TreeNode"), 'the explorer double-click is still in the driver');
});

test('java-real-check.mjs writes notRunLine for the colours and debug points', () => {
  const text = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  assert.ok(text.includes("notRunLine('java-real-colours')"), 'the colours point has no NOT RUN line');
  assert.ok(text.includes("notRunBecauseLine('java-real-debug', 'no breakpoint')"), 'the debug point has no NOT RUN line');
});

test('java-real-check.mjs takes the file-open picture before the colours picture', () => {
  const text = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  assert.ok(text.indexOf("shot(page, 'file-open')") !== -1, 'no file-open picture');
  assert.ok(text.indexOf("shot(page, 'file-open')") < text.indexOf("shot(page, 'colours')"), 'the file-open picture is not before the colours picture');
});

// The launch configuration of the debug point: the launch.json the Java folder holds, so Start Debugging finds a configuration.
const PACKAGE_JSON_PATH = '/tmp/28l-chat-merge/packages/vscode-java/package.json';
const packageJsonPresent = (() => {
  try {
    readFileSync(PACKAGE_JSON_PATH, 'utf8');
    return true;
  } catch {
    return false;
  }
})();

test('debug launch: launchConfigurationText parses as JSON with version 0.2.0', () => {
  const parsed = JSON.parse(reads.launchConfigurationText('/x/Hello.java'));
  assert.equal(parsed.version, '0.2.0');
});

test('debug launch: launchConfigurationText has one jawata launch configuration whose program is the path given', () => {
  const configurations = JSON.parse(reads.launchConfigurationText('/x/Hello.java')).configurations;
  assert.equal(configurations.length, 1);
  assert.equal(configurations[0].type, 'jawata');
  assert.equal(configurations[0].request, 'launch');
  assert.equal(configurations[0].program, '/x/Hello.java');
});

test('debug launch: the configuration name is the one the jawata Java extension declares',
  { skip: packageJsonPresent ? false : `${PACKAGE_JSON_PATH} is absent, the name cannot be compared` }, () => {
    const declared = JSON.parse(readFileSync(PACKAGE_JSON_PATH, 'utf8')).contributes.debuggers
      .find((d) => d.type === 'jawata').initialConfigurations.find((c) => c.request === 'launch').name;
    assert.equal(JSON.parse(reads.launchConfigurationText('/x/Hello.java')).configurations[0].name, declared);
  });

test('debug launch: java-real-check.mjs writes the launch.json through launchConfigurationText into the .theia folder of the Java folder', () => {
  const text = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  assert.ok(text.includes('launchConfigurationText('), 'the driver does not write the launch configuration');
  assert.ok(text.includes("'.theia'"), 'the driver does not name the .theia folder');
  assert.ok(text.includes('launch.json'), 'the driver does not name launch.json');
});

test('debug launch: the debug point presses F5, not the palette command', () => {
  const text = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  assert.ok(text.includes("keyboard.press('F5')"), 'the debug point does not press F5');
  assert.equal(text.includes('Debug: Start Debugging'), false, 'the palette command is still typed');
  assert.equal(text.includes("keyboard.press('KeyP')"), false, 'the palette key is still pressed');
});

test('serveReading: text that is not JSON reads not ok, saying it is not JSON', () => {
  const result = serveReading('engineUrl=http://127.0.0.1:41111');
  assert.equal(result.ok, false);
  assert.match(result.why, /not JSON/);
});

test('serveReading: a missing or blank engineUrl reads not ok, naming engineUrl', () => {
  for (const text of [JSON.stringify({ engineToken: 'stand-in-token' }), JSON.stringify({ engineUrl: '  ', engineToken: 'stand-in-token' })]) {
    const result = serveReading(text);
    assert.equal(result.ok, false);
    assert.match(result.why, /engineUrl/);
  }
});

test('serveReading: a missing or blank engineToken reads not ok, naming engineToken and showing no token value', () => {
  for (const text of [JSON.stringify({ engineUrl: 'http://127.0.0.1:41111' }), JSON.stringify({ engineUrl: 'http://127.0.0.1:41111', engineToken: '  ' })]) {
    const result = serveReading(text);
    assert.equal(result.ok, false);
    assert.match(result.why, /engineToken/);
    assert.ok(!result.why.includes('http://127.0.0.1:41111'));
  }
});

test('redactedLines replaces each usable secret with <redacted> and leaves the lines when no secret is usable', () => {
  assert.deepEqual(redactedLines(['a stand-in-token b'], ['stand-in-token']), ['a <redacted> b']);
  assert.deepEqual(redactedLines(['a b'], []), ['a b']);
  assert.deepEqual(redactedLines(['a b'], ['']), ['a b']);
});

test('realServerReading: a Java line that runs the jar with --version is not counted as the bridge', () => {
  const processList = `/usr/bin/java -jar ${JAR} --version`;
  assert.equal(realServerReading({ processList, engineJar: JAR }), `READ java-real-one-server: FAIL 0 processes name the engine jar ${JAR} as the bridge (--lsp)`);
});

test('realServerReading: a non-Java program that names the jar and --lsp is not counted', () => {
  assert.equal(realServerReading({ processList: `/usr/bin/node ${JAR} --lsp`, engineJar: JAR }), `READ java-real-one-server: FAIL 0 processes name the engine jar ${JAR} as the bridge (--lsp)`);
});

test('java-real-check.mjs takes its settings from realServerSettings with the java program path and the serve values', () => {
  const source = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  assert.ok(source.includes('javaProgramPath'), 'java-real-check.mjs does not name javaProgramPath');
  assert.ok(source.includes('realServerSettings(ENGINE_JAR, javaPath, serve)'), 'java-real-check.mjs does not call realServerSettings(ENGINE_JAR, javaPath, serve)');
});

test('java-real-check.mjs prints the java process lines as DIAG and a PICTURE line per point', () => {
  const source = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  assert.ok(source.includes('DIAG java-process'), 'java-real-check.mjs does not name DIAG java-process');
  assert.ok(source.includes('PICTURE'), 'java-real-check.mjs does not name PICTURE');
});

test('java-real-check.mjs reads the serve file first, and its no-running-engine FAIL comes before the first use of ENGINE_JAR in main', () => {
  const source = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  assert.ok(source.includes('/tmp/c4-live/serve.json'), 'the driver does not name /tmp/c4-live/serve.json');
  assert.ok(source.includes('FAIL java-real-check: no running engine: '), 'the driver does not print the no-running-engine FAIL');
  const start = source.indexOf('async function main');
  const serveAt = source.indexOf('SERVE_JSON', start);
  const engineAt = source.indexOf('ENGINE_JAR', start);
  assert.ok(serveAt !== -1 && serveAt < engineAt, 'the serve file is not checked before ENGINE_JAR is used in main');
});

test('java-real-check.mjs calls serveReading and writes the settings file with mode 0o600', () => {
  const source = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  assert.ok(source.includes('serveReading('), 'the driver does not call serveReading');
  const line = source.split('\n').find((l) => l.includes("'settings.json'"));
  assert.ok(line !== undefined && line.includes('0o600'), 'the settings file is not written with mode 0o600');
});

test('no line of java-real-check.mjs that prints, throws or spawns also names the engine token', () => {
  const source = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  for (const line of source.split('\n')) {
    if (/console\.log|throw new Error|spawn\(|execFileSync\(/.test(line)) {
      assert.ok(!/engineToken|JAWATA_KEY/.test(line), `a printing, throwing or spawning line names the token: ${line}`);
    }
  }
});

test('the DIAG java-process loop prints its lines through redactedLines', () => {
  const source = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  const line = source.split('\n').find((l) => l.includes('DIAG java-process'));
  assert.ok(line !== undefined && line.includes('redactedLines('), 'the DIAG java-process line does not pass through redactedLines');
});

test('the top comment of java-real-check.mjs no longer says the command has no --url and names the live-serve job', () => {
  const head = readFileSync(join(here, 'java-real-check.mjs'), 'utf8').split('\n').slice(0, 16).join('\n');
  assert.equal(head.includes('with no `--url`'), false, 'the top comment still says the command has no --url');
  assert.ok(head.includes('live-serve'), 'the top comment does not name the live-serve job');
});

const NOW = 1000000000000;

test('serveFreshReading: a serve file 599 s old reads ok', () => {
  assert.equal(serveFreshReading({ exists: true, mtimeMs: NOW - 599000, nowMs: NOW }), 'READ java-real-served: ok');
});

test('serveFreshReading: a serve file 601 s old reads FAIL, naming the age and the stale file', () => {
  assert.match(serveFreshReading({ exists: true, mtimeMs: NOW - 601000, nowMs: NOW }), /^READ java-real-served: FAIL .*601 s old.*stale file/);
});

test('serveFreshReading: a serve file exactly 600 s old is not strictly newer, so it reads FAIL', () => {
  assert.match(serveFreshReading({ exists: true, mtimeMs: NOW - 600000, nowMs: NOW }), /^READ java-real-served: FAIL .*stale file/);
});

test('serveFreshReading: a missing serve file reads FAIL with the live-serve job not running', () => {
  assert.equal(
    serveFreshReading({ exists: false, mtimeMs: 0, nowMs: NOW }),
    'READ java-real-served: FAIL /tmp/c4-live/serve.json is missing, the live-serve job is not running',
  );
});

test('java-real-check.mjs checks the serve file age with statSync before its first use of ENGINE_JAR in main', () => {
  const source = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  assert.ok(source.includes('serveFreshReading'), 'the driver does not name serveFreshReading');
  assert.ok(source.includes('statSync('), 'the driver does not call statSync');
  const start = source.indexOf('async function main');
  const fresh = source.indexOf('serveFreshReading(', start);
  const engine = source.indexOf('ENGINE_JAR', start);
  assert.ok(fresh !== -1 && fresh < engine, 'the serve age check is not before ENGINE_JAR in main');
});

test('lspInitializeBytes: a Content-Length header with the body byte length, then an initialize request with id 1', () => {
  const text = lspInitializeBytes().toString('utf8');
  const sep = text.indexOf('\r\n\r\n');
  assert.ok(sep !== -1, 'no blank line after the header');
  const header = text.slice(0, sep);
  const body = text.slice(sep + 4);
  assert.ok(header.startsWith('Content-Length: '), `header is ${header}`);
  assert.equal(Number(header.slice('Content-Length: '.length)), Buffer.byteLength(body));
  const message = JSON.parse(body);
  assert.equal(message.method, 'initialize');
  assert.equal(message.id, 1);
});

test('bridgeReading: a still running bridge with no error text reads ok', () => {
  assert.equal(bridgeReading({ stderrText: '', exitCode: null, secrets: [] }), 'READ java-real-bridge: ok');
});

test('bridgeReading: the no-resident message reads FAIL holding no resident named', () => {
  const line = bridgeReading({ stderrText: 'jawata --lsp: no resident named; pass --url <base url> or set JAWATA_URL', exitCode: 2, secrets: [] });
  assert.ok(line.startsWith('READ java-real-bridge: FAIL '), line);
  assert.ok(line.includes('no resident named'));
});

test('bridgeReading: the key-refused message reads FAIL holding key was refused', () => {
  const line = bridgeReading({ stderrText: 'jawata --lsp: the resident answered 401 to a message (the key was refused)', exitCode: 2, secrets: [] });
  assert.ok(line.startsWith('READ java-real-bridge: FAIL '), line);
  assert.ok(line.includes('key was refused'));
});

test('bridgeReading: a secret in the error text is shown as <redacted> and never in the line', () => {
  const line = bridgeReading({ stderrText: 'the resident does not answer for stand-in-token', exitCode: 2, secrets: ['stand-in-token'] });
  assert.ok(line.includes('<redacted>'), line);
  assert.ok(!line.includes('stand-in-token'), line);
});

test('bridgeReading: an exit with no error text reads FAIL with the exit code and said nothing', () => {
  assert.equal(
    bridgeReading({ stderrText: '', exitCode: 2, secrets: [] }),
    'READ java-real-bridge: FAIL the engine bridge ended with exit code 2 and said nothing',
  );
});

test('bridgeReading: the error text in a FAIL line is cut to 300 characters', () => {
  const line = bridgeReading({ stderrText: `does not answer ${'x'.repeat(400)}`, exitCode: 2, secrets: [] });
  const shown = line.slice(line.indexOf('the engine bridge said: ') + 'the engine bridge said: '.length);
  assert.ok(shown.length <= 300, `the shown text is ${shown.length} characters`);
});

test('java-real-check.mjs runs the bridge pre-flight before the app starts, with the phrases and the wait limit named', () => {
  const source = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  assert.ok(source.includes('bridgeReading'), 'the driver does not name bridgeReading');
  assert.ok(source.includes('lspInitializeBytes'), 'the driver does not name lspInitializeBytes');
  assert.ok(source.includes('WAIT.preflightMs'), 'the driver does not name WAIT.preflightMs');
  assert.ok(source.indexOf('bridgeReading(') < source.indexOf('spawn(ELECTRON'), 'the pre-flight comes after the app starts');
});

test('no line of java-real-check.mjs that names the token also holds console.log or args', () => {
  const source = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  for (const line of source.split('\n')) {
    if (/engineToken|JAWATA_KEY/.test(line)) {
      assert.ok(!/console\.log|args/.test(line), `a token line also prints or passes args: ${line}`);
    }
  }
});

test('realServerReading: only the check jar with --lsp is counted, not the studio jar in the cache', () => {
  const processList = [
    `/usr/bin/java -jar /home/someone/.cache/jawata-studio/tools/jawata/current/jawata.jar --lsp --stdio`,
    `/usr/bin/java -jar ${JAR} --lsp`,
  ].join('\n');
  assert.equal(realServerReading({ processList, engineJar: JAR }), 'READ java-real-one-server: ok');
});

test('realServerReading: without the check jar line the reading is FAIL with 0', () => {
  const processList = '/usr/bin/java -jar /home/someone/.cache/jawata-studio/tools/jawata/current/jawata.jar --lsp --stdio';
  assert.match(realServerReading({ processList, engineJar: JAR }), /^READ java-real-one-server: FAIL 0 processes/);
});

test('the DIAG java-process filter names ENGINE_JAR or the --lsp word, not only java', () => {
  const source = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  const line = source.split('\n').find((l) => l.includes('.slice(0, 10)'));
  assert.ok(line !== undefined && line.includes('ENGINE_JAR'), `the DIAG filter does not name ENGINE_JAR: ${line}`);
});

test('java-real-check.mjs no longer writes the bare command java', () => {
  const source = readFileSync(join(here, 'java-real-check.mjs'), 'utf8');
  assert.ok(!source.includes("command: 'java'"), 'java-real-check.mjs still writes command: java');
});
