// Tests the pure readers of the Java command window check on sample values; no window, no engine, no process is started.
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  JAVA_COMMAND_SHORTS,
  TOAST_TEXT,
  cmdLine,
  sourcePathsAnswerReading,
  dapLine,
  notBuiltLine,
  notBuiltDebugLine,
  settingNotBuiltLine,
  commandTable,
  paletteReading,
  toastReading,
  moduleInfoReading,
  pasteReading,
  snippetReading,
  runtimeReading,
  sourcePathReading,
  debuggerReading,
  symbolsReading,
  bridgeRestartReading,
  errorToastReading,
} from './java-commands-reads.mjs';

const MANIFEST = '/tmp/28l-chat-merge/packages/vscode-java/package.json';

/** A manifest object whose commands are the given ids, each titled `jawata Java: <id>`. */
function manifestOf(ids) {
  return { contributes: { commands: ids.map(id => ({ command: id, title: `jawata Java: ${id}` })) } };
}

const TWELVE_IDS = [
  'java.projectConfiguration.update', 'java.project.import.command', 'java.workspace.compile', 'java.project.build',
  'java.clean.workspace', 'java.runtimes.add', 'java.project.updateSourceAttachment.command',
  'java.project.addToSourcePath.command', 'java.project.removeFromSourcePath.command',
  'java.project.listSourcePaths.command', 'java.project.createModuleInfo.command', 'java.action.filesExplorerPasteAction',
];

test('cmdLine ok names the short and the detail', () => {
  assert.equal(cmdLine({ short: 'compile', ok: true, detail: 'the workspace compiled' }),
    'READ java-cmd-compile: ok the workspace compiled');
});

test('cmdLine FAIL quotes the drawn text after the colon', () => {
  assert.equal(cmdLine({ short: 'compile', ok: false, detail: 'the page drew: no toast' }),
    'READ java-cmd-compile: FAIL the page drew: no toast');
});

test('cmdLine cuts a FAIL detail at 160 characters and adds nothing after the cut', () => {
  const line = cmdLine({ short: 'compile', ok: false, detail: 'x'.repeat(300) });
  assert.equal(line, `READ java-cmd-compile: FAIL ${'x'.repeat(160)}`);
});

test('cmdLine replaces the value of a token, key, secret or password in a FAIL detail', () => {
  assert.equal(cmdLine({ short: 'compile', ok: false, detail: 'token=abc123 refused' }),
    'READ java-cmd-compile: FAIL token=<redacted> refused');
});

test('dapLine ok names the request and the effect', () => {
  assert.equal(dapLine({ request: 'pause', ok: true, detail: 'the thread stopped' }),
    'READ java-dap-pause: ok the thread stopped');
});

test('dapLine FAIL names the request and what was not seen', () => {
  assert.equal(dapLine({ request: 'pause', ok: false, detail: 'the effect was not seen' }),
    'READ java-dap-pause: FAIL the effect was not seen');
});

test('notBuiltLine writes name and why', () => {
  assert.equal(notBuiltLine({ name: 'attach', why: 'waits for a control' }), 'NOT BUILT: attach: waits for a control');
});

test('notBuiltDebugLine says the request has no UI control', () => {
  assert.equal(notBuiltDebugLine('attach'), 'NOT BUILT: attach: no UI control');
});

test('settingNotBuiltLine gives the three fixed lines exactly as written', () => {
  assert.equal(settingNotBuiltLine('jawata.formatter.profile'),
    'NOT BUILT: jawata.formatter.profile: waits for the engine route');
  assert.equal(settingNotBuiltLine('jawata.annotation.processing'),
    'NOT BUILT: jawata.annotation.processing: waits for the engine route');
  assert.equal(settingNotBuiltLine('jawataJava.runtimes'),
    'NOT BUILT: jawataJava.runtimes: waits for the engine route');
});

test('the command table of a 12-command manifest has twelve rows with their titles and no missing id', () => {
  const built = TWELVE_IDS.join('\n');
  const table = commandTable({ manifest: manifestOf(TWELVE_IDS), built });
  assert.equal(table.rows.length, 12);
  assert.deepEqual(table.missing, []);
  assert.equal(table.rows[0].title, `jawata Java: ${TWELVE_IDS[0]}`);
});

test('a manifest that lacks two ids gives null titles for those two and lists both as missing', () => {
  const ids = TWELVE_IDS.slice(2);
  const table = commandTable({ manifest: manifestOf(ids), built: TWELVE_IDS.join('\n') });
  const nulls = table.rows.filter(r => r.title === null).map(r => r.id);
  assert.deepEqual(nulls, TWELVE_IDS.slice(0, 2));
  assert.deepEqual(table.missing, TWELVE_IDS.slice(0, 2));
});

test('a built text that lacks one id lists exactly that id as missing', () => {
  const built = TWELVE_IDS.filter(id => id !== 'java.clean.workspace').join('\n');
  const table = commandTable({ manifest: manifestOf(TWELVE_IDS), built });
  assert.deepEqual(table.missing, ['java.clean.workspace']);
});

test('paletteReading is ok when the palette rows offer the title', () => {
  assert.equal(paletteReading({ short: 'compile', title: 'jawata Java: Compile Workspace', rows: ['jawata Java: Compile Workspace', 'Other'] }),
    'READ java-cmd-compile: ok offered in the palette');
});

test('paletteReading FAIL names the title and the rows', () => {
  assert.equal(paletteReading({ short: 'compile', title: 'jawata Java: Compile Workspace', rows: ['Other', 'Another'] }),
    'READ java-cmd-compile: FAIL the palette does not offer jawata Java: Compile Workspace; rows: Other | Another');
});

test('toastReading is ok when the page shows the expected toast of the command', () => {
  assert.equal(toastReading({ short: 'create-module-info', page: 'x\njawata Java: jawata.project.createModuleInfo done\n' }),
    'READ java-cmd-create-module-info: ok the toast jawata Java: jawata.project.createModuleInfo done');
});

test('toastReading FAIL quotes the toast drawn when it is not the expected one', () => {
  assert.equal(toastReading({ short: 'create-module-info', page: 'jawata Java: the engine refused' }),
    'READ java-cmd-create-module-info: FAIL the toast drawn is jawata Java: the engine refused; expected jawata Java: jawata.project.createModuleInfo done');
});

test('toastReading FAIL says no toast when the page has none', () => {
  assert.equal(toastReading({ short: 'create-module-info', page: 'nothing here' }),
    'READ java-cmd-create-module-info: FAIL no toast');
});

test('toastReading answers null for a command that has no toast in the sources', () => {
  assert.equal(toastReading({ short: 'compile', page: '' }), null);
  assert.ok(TOAST_TEXT['create-module-info']);
});

test('moduleInfoReading is ok when module-info.java exists and declares a module', () => {
  assert.equal(moduleInfoReading({ files: ['module-info.java'], moduleText: 'module app {\n}\n' }),
    'READ java-cmd-create-module-info: ok module-info.java has a module declaration');
});

test('moduleInfoReading FAIL names the missing file', () => {
  assert.equal(moduleInfoReading({ files: ['Main.java'], moduleText: '' }),
    'READ java-cmd-create-module-info: FAIL module-info.java is missing');
});

test('moduleInfoReading FAIL names a file with no module declaration', () => {
  assert.equal(moduleInfoReading({ files: ['module-info.java'], moduleText: '// empty' }),
    'READ java-cmd-create-module-info: FAIL no module declaration in module-info.java');
});

test('pasteReading is ok when the package line changes from another package to the target', () => {
  assert.equal(pasteReading({ before: 'package a;\n', after: 'package b;\n', targetPackage: 'b' }),
    'READ java-cmd-paste: ok the package line went from a to b');
});

test('pasteReading FAIL quotes the package line seen after the paste', () => {
  assert.equal(pasteReading({ before: 'package a;\n', after: 'package a;\n', targetPackage: 'b' }),
    'READ java-cmd-paste: FAIL the package line after the paste is "package a;", not package b');
});

test('snippetReading is ok when the widget offers the snippet of the file for the typed prefix', () => {
  const snippets = { 'Main method': { prefix: 'main', body: ['x'] }, 'Sysout': { prefix: ['sysout', 'print'], body: ['y'] } };
  assert.equal(snippetReading({ snippets, typed: 'print', widgetTexts: ['Sysout - Print'] }),
    'READ java-snippet-print: ok the widget offers snippet Sysout for print');
});

test('snippetReading FAIL when the widget does not offer the snippet', () => {
  const snippets = { 'Main method': { prefix: 'main', body: ['x'] } };
  assert.equal(snippetReading({ snippets, typed: 'main', widgetTexts: ['Other'] }),
    'READ java-snippet-main: FAIL the suggestion widget offers Other');
});

test('runtimeReading is ok when jawataJava.runtimes holds the entry', () => {
  const settingsText = JSON.stringify({ 'jawataJava.runtimes': [{ name: 'JavaSE-21', path: '/jdk21' }] });
  assert.equal(runtimeReading({ settingsText, name: 'JavaSE-21', path: '/jdk21' }),
    'READ java-cmd-add-runtime: ok jawataJava.runtimes holds JavaSE-21: /jdk21');
});

test('runtimeReading FAIL when the entry is missing', () => {
  const settingsText = JSON.stringify({ 'jawataJava.runtimes': [] });
  assert.equal(runtimeReading({ settingsText, name: 'JavaSE-21', path: '/jdk21' }),
    'READ java-cmd-add-runtime: FAIL jawataJava.runtimes does not hold JavaSE-21: /jdk21');
});

test('sourcePathReading is ok when the logged answer is ok and names the folder', () => {
  const logText = 'line\n' + JSON.stringify({ ok: true, sourcePaths: ['/work/app/gen'] }, null, 2) + '\n';
  assert.equal(sourcePathReading({ logText, folder: '/work/app/gen' }),
    'READ java-cmd-list-source-paths: ok the source paths include /work/app/gen');
});

test('sourcePathReading FAIL when the logged answer does not name the folder', () => {
  const logText = JSON.stringify({ ok: true, sourcePaths: [] });
  assert.equal(sourcePathReading({ logText, folder: '/work/app/gen' }),
    'READ java-cmd-list-source-paths: FAIL the answer does not name /work/app/gen');
});

test('sourcePathReading is ok when the row objects of the answer name the folder', () => {
  const logText = JSON.stringify({ ok: true, sourcePaths: [{ path: '/work/app/gen', output: '/work/app/bin' }], libraries: [] }, null, 2);
  assert.equal(sourcePathReading({ logText, folder: '/work/app/gen' }),
    'READ java-cmd-list-source-paths: ok the source paths include /work/app/gen');
});

test('sourcePathReading reads the answer inside a page text that holds other braces', () => {
  const answer = JSON.stringify({ ok: true, sourcePaths: [{ path: '/work/app/gen', output: '/work/app/bin' }], libraries: [] }, null, 2);
  const logText = 'public class Hello { }\n' + answer + '\n{ not json }\n';
  assert.equal(sourcePathReading({ logText, folder: '/work/app/gen' }),
    'READ java-cmd-list-source-paths: ok the source paths include /work/app/gen');
});

test('sourcePathReading FAIL when the rows name only another folder', () => {
  const logText = JSON.stringify({ ok: true, sourcePaths: [{ path: '/work/app/src' }] });
  assert.equal(sourcePathReading({ logText, folder: '/work/app/gen' }),
    'READ java-cmd-list-source-paths: FAIL the answer does not name /work/app/gen');
});

test('sourcePathReading FAIL when the answer is not ok even though a row names the folder', () => {
  const logText = JSON.stringify({ ok: false, sourcePaths: [{ path: '/work/app/gen', output: null }] });
  assert.equal(sourcePathReading({ logText, folder: '/work/app/gen' }),
    'READ java-cmd-list-source-paths: FAIL the answer does not name /work/app/gen');
});

test('sourcePathReading FAIL when the text holds no JSON at all', () => {
  assert.equal(sourcePathReading({ logText: 'no answer was printed here', folder: '/work/app/gen' }),
    'READ java-cmd-list-source-paths: FAIL the answer does not name /work/app/gen');
});

test('debuggerReading is ok when the control was found and the effect seen with no error', () => {
  assert.equal(debuggerReading({ request: 'pause', controlFound: true, effectSeen: true, errorText: '', effect: 'the thread stopped' }),
    'READ java-dap-pause: ok the thread stopped');
});

test('debuggerReading FAIL quotes the error text', () => {
  assert.equal(debuggerReading({ request: 'pause', controlFound: true, effectSeen: false, errorText: 'boom', effect: 'the thread stopped' }),
    'READ java-dap-pause: FAIL boom');
});

test('debuggerReading gives the NOT BUILT line, not a FAIL, when no control was found', () => {
  assert.equal(debuggerReading({ request: 'pause', controlFound: false, effectSeen: false, errorText: '', effect: 'the thread stopped' }),
    'NOT BUILT: pause: no UI control');
});

test('the module imports nothing but node built-ins and ./java-real-reads.mjs', () => {
  const source = readFileSync(new URL('./java-commands-reads.mjs', import.meta.url), 'utf8');
  for (const match of source.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
    const target = match[1];
    assert.ok(target.startsWith('node:') || target === './java-real-reads.mjs', `forbidden import ${target}`);
  }
});

test('the real manifest names all twelve command ids, each with a title that starts jawata Java: ', t => {
  if (!existsSync(MANIFEST)) {
    t.skip(`the manifest ${MANIFEST} is not on disk`);
    return;
  }
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const table = commandTable({ manifest, built: TWELVE_IDS.join('\n') });
  assert.equal(JAVA_COMMAND_SHORTS.length, 12);
  for (const row of table.rows) {
    assert.ok(row.title !== null && row.title.startsWith('jawata Java: '), `${row.id} has no jawata Java: title`);
  }
});

test('symbolsReading is ok when the engine answer lists the class', () => {
  assert.equal(symbolsReading({ short: 'build', symbols: ['Foo', 'Bar'], className: 'Bar', why: 'after the refresh' }),
    'READ java-cmd-build: ok the engine lists Bar (after the refresh)');
});

test('symbolsReading FAIL names the names the engine answered when the class is not listed', () => {
  assert.equal(symbolsReading({ short: 'build', symbols: ['Foo', 'Baz'], className: 'Bar', why: 'after the refresh' }),
    "READ java-cmd-build: FAIL the engine's answer lists no Bar: Foo, Baz");
});

test('symbolsReading FAIL says no engine answer when the symbols are undefined', () => {
  assert.equal(symbolsReading({ short: 'build', symbols: undefined, className: 'Bar', why: 'after the refresh' }),
    'READ java-cmd-build: FAIL no engine answer');
});

test('bridgeRestartReading is ok when a new bridge process replaces the first old one', () => {
  assert.equal(bridgeRestartReading({ short: 'clean-workspace', before: [100], after: [200] }),
    'READ java-cmd-clean-workspace: ok the language bridge restarted: pid 100 gone, pid 200 started');
});

test('bridgeRestartReading FAIL when no bridge process is running after the command', () => {
  assert.equal(bridgeRestartReading({ short: 'clean-workspace', before: [100], after: [] }),
    'READ java-cmd-clean-workspace: FAIL no bridge process after the command');
});

test('bridgeRestartReading FAIL when no process after the command is new', () => {
  assert.equal(bridgeRestartReading({ short: 'clean-workspace', before: [100], after: [100] }),
    'READ java-cmd-clean-workspace: FAIL the language bridge was not restarted: pids 100');
});

test('errorToastReading is ok when the page text holds no command error', () => {
  assert.equal(errorToastReading({ short: 'compile', bodyText: 'the page\nAll good', commandId: 'java.workspace.compile' }),
    'READ java-cmd-compile: ok the command ran and the page shows no error (the page draws no answer for this command)');
});

test('errorToastReading FAIL quotes the not-found text of the contributed command', () => {
  assert.equal(errorToastReading({ short: 'compile', bodyText: "x\ncommand 'java.workspace.compile' not found", commandId: 'java.workspace.compile' }),
    "READ java-cmd-compile: FAIL command 'java.workspace.compile' not found");
});

test('errorToastReading FAIL quotes the safe-command not-found text', () => {
  assert.equal(errorToastReading({ short: 'compile', bodyText: 'Safe command with handle 7 not found', commandId: 'java.workspace.compile' }),
    'READ java-cmd-compile: FAIL Safe command with handle 7 not found');
});

test('run 9e list: a logText cut at the top of the answer gives the ok line', () => {
  const folder = '/work/app/gen';
  const logText = `{ "ok": true, "sourcePaths": [ {"path": "${folder}", "output": "x"}`;
  assert.equal(sourcePathReading({ logText, folder }),
    `READ java-cmd-list-source-paths: ok the source paths include ${folder}`);
});

test('run 9e list: a logText with only the tail of the answer gives the FAIL line', () => {
  const folder = '/work/app/gen';
  const logText = '  "libraries": [ {"path": "/work/app/extra-libs/lib.jar", "sourceAttachment": null} ] }';
  assert.equal(sourcePathReading({ logText, folder }),
    `READ java-cmd-list-source-paths: FAIL the answer does not name ${folder}`);
});

test('run 9e list: a folder that stands only after "libraries" gives the FAIL line', () => {
  const folder = '/work/app/gen';
  const logText = `"libraries": [ {"path": "${folder}", "sourceAttachment": null} ]`;
  assert.equal(sourcePathReading({ logText, folder }),
    `READ java-cmd-list-source-paths: FAIL the answer does not name ${folder}`);
});

test('run 9e list: a complete answer naming the folder still gives the ok line', () => {
  const folder = '/work/app/gen';
  const logText = JSON.stringify({ ok: true, sourcePaths: [{ path: folder, output: 'x' }], libraries: [] }, null, 2);
  assert.equal(sourcePathReading({ logText, folder }),
    `READ java-cmd-list-source-paths: ok the source paths include ${folder}`);
});

const LIST_OK = 'READ java-cmd-list-source-paths: ok the source paths include /work/app/src/extra/java';

test('16a engine answer: an absolute row equal to the folder gives the ok line', () => {
  const answer = { ok: true, sourcePaths: [{ path: '/work/app/src/extra/java', output: 'x' }], libraries: [] };
  assert.equal(sourcePathsAnswerReading({ answer, folder: '/work/app/src/extra/java', projectRoot: '/work/app' }), LIST_OK);
});

test('16a engine answer: a project-relative row of the folder gives the ok line', () => {
  const answer = { ok: true, sourcePaths: [{ path: 'src/extra/java', output: 'x' }], libraries: [] };
  assert.equal(sourcePathsAnswerReading({ answer, folder: '/work/app/src/extra/java', projectRoot: '/work/app' }), LIST_OK);
});

test('16a engine answer: a row with a trailing slash after the folder gives the ok line', () => {
  const answer = { ok: true, sourcePaths: [{ path: '/work/app/src/extra/java/', output: 'x' }], libraries: [] };
  assert.equal(sourcePathsAnswerReading({ answer, folder: '/work/app/src/extra/java', projectRoot: '/work/app' }), LIST_OK);
});

test('16a engine answer: a library row naming the folder is not counted', () => {
  const answer = {
    ok: true,
    sourcePaths: [{ path: '/work/app/src/main/java', output: 'x' }],
    libraries: [{ path: '/work/app/src/extra/java', output: 'x' }],
  };
  assert.equal(
    sourcePathsAnswerReading({ answer, folder: '/work/app/src/extra/java', projectRoot: '/work/app' }),
    "READ java-cmd-list-source-paths: FAIL the engine's source paths do not name /work/app/src/extra/java; rows: /work/app/src/main/java",
  );
});

test('16a engine answer: empty source paths give the FAIL line ending rows: (none)', () => {
  const answer = { ok: true, sourcePaths: [], libraries: [] };
  assert.equal(
    sourcePathsAnswerReading({ answer, folder: '/work/app/src/extra/java', projectRoot: '/work/app' }),
    "READ java-cmd-list-source-paths: FAIL the engine's source paths do not name /work/app/src/extra/java; rows: (none)",
  );
});

test('16a engine answer: a refused answer gives the engine refused line with its message', () => {
  const answer = { ok: false, message: 'no loaded project contains /x' };
  assert.equal(
    sourcePathsAnswerReading({ answer, folder: '/work/app/src/extra/java', projectRoot: '/work/app' }),
    'READ java-cmd-list-source-paths: FAIL the engine refused: no loaded project contains /x',
  );
});

test('16a engine answer: an undefined answer gives the no engine answer line', () => {
  assert.equal(
    sourcePathsAnswerReading({ answer: undefined, folder: '/work/app/src/extra/java', projectRoot: '/work/app' }),
    'READ java-cmd-list-source-paths: FAIL no engine answer',
  );
});

test('16a engine answer: a token-like value in a row path is redacted in the FAIL line', () => {
  const answer = { ok: true, sourcePaths: [{ path: '/a/key=SECRET123/b', output: 'x' }], libraries: [] };
  const line = sourcePathsAnswerReading({ answer, folder: '/z', projectRoot: '/work/app' });
  assert.ok(line.includes('/a/key=<redacted>'), line);
  assert.ok(!line.includes('SECRET123'), line);
});

// A path wrapped over lines by the narrow Output panel: the newlines sit inside the path string.
const WRAPPED_ANSWER = '{\n  "ok": true,\n  "sourcePaths": [\n    {\n      "path": "/work/\napp/\ngen",\n      "output": "x"\n    }\n  ],\n  "libraries": []\n}';

test('run 9f path: a path wrapped over lines inside the answer gives the ok line', () => {
  assert.equal(sourcePathReading({ logText: WRAPPED_ANSWER, folder: '/work/app/gen' }),
    'READ java-cmd-list-source-paths: ok the source paths include /work/app/gen');
});

test('run 9f path: the same wrapped answer with no-break spaces gives the ok line', () => {
  assert.equal(sourcePathReading({ logText: WRAPPED_ANSWER.replace(/ /g, '\u00A0'), folder: '/work/app/gen' }),
    'READ java-cmd-list-source-paths: ok the source paths include /work/app/gen');
});

test('run 9f path: the folder only as a libraries path gives the FAIL line', () => {
  const logText = '"sourcePaths": [], "libraries": [ {"path": "/work/app/gen", "sourceAttachment": null} ]';
  assert.equal(sourcePathReading({ logText, folder: '/work/app/gen' }),
    'READ java-cmd-list-source-paths: FAIL the answer does not name /work/app/gen');
});

test('run 9f path: a source row naming another folder gives the FAIL line', () => {
  const logText = '"sourcePaths": [ {"path": "/other/place", "output": "x"} ], "libraries": []';
  assert.equal(sourcePathReading({ logText, folder: '/work/app/gen' }),
    'READ java-cmd-list-source-paths: FAIL the answer does not name /work/app/gen');
});
