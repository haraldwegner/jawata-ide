// The pure readers of the window check (A3): what the extension list, About and the command palette show, judged against the
// expected names. The module holds no file, network or window access; the driver (window-check.mjs) feeds it what it read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  expectedExtensionNames, missingNames, aboutShowsName, controlTitle, presentLabels, verdict, appFailureBlock,
} from './window-reads.mjs';
import * as reads from './window-reads.mjs';
import { readFileSync } from 'node:fs';

const ok = (name) => `READ ${name}: ok`;

test('expectedExtensionNames gives each manifest its displayName and falls back to its name when there is none', () => {
  assert.deepStrictEqual(
    expectedExtensionNames([{ name: 'jawata-chat', displayName: 'jawata chat' }, { name: 'jawata-java' }]),
    ['jawata chat', 'jawata-java'],
  );
});

test('missingNames returns an empty list when every expected name equals some shown line, trimmed and case-insensitive', () => {
  assert.deepStrictEqual(missingNames(['  jawata Chat ', 'x'], ['jawata chat']), []);
});

test('missingNames returns exactly the absent name when an expected name is not shown', () => {
  assert.deepStrictEqual(missingNames(['a'], ['a', 'b']), ['b']);
});

test('aboutShowsName is true when the first non-empty line of the dialog text is the name', () => {
  assert.equal(aboutShowsName('\n  jawata-ide\nTheia\n', 'jawata-ide'), true);
});

test('aboutShowsName is false when the name is only in a later line', () => {
  assert.equal(aboutShowsName('Theia\njawata-ide', 'jawata-ide'), false);
});

test('controlTitle returns the first command title of a manifest and throws when the manifest has no command', () => {
  const manifest = { contributes: { commands: [{ command: 'jawata-java.showLog', title: 'jawata Java: Show Log' }] } };
  assert.equal(controlTitle(manifest), 'jawata Java: Show Log');
  assert.throws(() => controlTitle({ contributes: {} }));
  assert.throws(() => controlTitle({ contributes: { commands: [] } }));
});

test('presentLabels returns the labels that equal some palette row, and none for a different case', () => {
  assert.deepStrictEqual(
    presentLabels(['  AI: Add local MCP config... ', 'Other'], ['AI: Add local MCP config...']),
    ['AI: Add local MCP config...'],
  );
  assert.deepStrictEqual(presentLabels(['ai: add local mcp config...'], ['AI: Add local MCP config...']), []);
});

test('verdict fails nothing and reads ok for extensions, about and palette when every check holds', () => {
  const reading = {
    extensions: { shown: ['jawata chat', 'jawata Java'], expected: ['jawata chat', 'jawata Java'] },
    about: { text: 'jawata-ide\nTheia', name: 'jawata-ide' },
    palette: {
      control: { title: 'jawata Java: Show Log', rows: ['jawata Java: Show Log'] },
      forbidden: [{ label: 'Show AI Settings', rows: [] }],
    },
  };
  const result = verdict(reading);
  assert.equal(result.failed, false);
  assert.deepStrictEqual(result.lines, [ok('extensions'), ok('about'), ok('palette')]);
});

test('verdict fails and names the label when a forbidden palette label is present', () => {
  const reading = {
    extensions: { shown: ['jawata chat'], expected: ['jawata chat'] },
    about: { text: 'jawata-ide', name: 'jawata-ide' },
    palette: {
      control: { title: 'jawata Java: Show Log', rows: ['jawata Java: Show Log'] },
      forbidden: [{ label: 'Show AI Settings', rows: ['Show AI Settings'] }],
    },
  };
  const result = verdict(reading);
  assert.equal(result.failed, true);
  assert.ok(result.lines.some((l) => l.startsWith('READ palette: FAIL') && l.includes('Show AI Settings')), result.lines.join('\n'));
});

test('verdict fails with READ palette: FAIL control when the control title is not found, though no forbidden label is present', () => {
  const reading = {
    extensions: { shown: ['jawata chat'], expected: ['jawata chat'] },
    about: { text: 'jawata-ide', name: 'jawata-ide' },
    palette: {
      control: { title: 'jawata Java: Show Log', rows: [] },
      forbidden: [{ label: 'Show AI Settings', rows: [] }],
    },
  };
  const result = verdict(reading);
  assert.equal(result.failed, true);
  assert.ok(result.lines.some((l) => l.startsWith('READ palette: FAIL control')), result.lines.join('\n'));
});

test('verdict fails with READ extensions: FAIL naming the missing name when an expected extension is not shown', () => {
  const reading = {
    extensions: { shown: ['jawata chat'], expected: ['jawata chat', 'jawata Java'] },
    about: { text: 'jawata-ide', name: 'jawata-ide' },
    palette: {
      control: { title: 'jawata Java: Show Log', rows: ['jawata Java: Show Log'] },
      forbidden: [{ label: 'Show AI Settings', rows: [] }],
    },
  };
  const result = verdict(reading);
  assert.equal(result.failed, true);
  assert.ok(result.lines.some((l) => l.startsWith('READ extensions: FAIL') && l.includes('jawata Java')), result.lines.join('\n'));
});

test('appFailureBlock gives the last 40 log lines after the exit code status, prefixed app: , for a 100-line log', () => {
  const text = Array.from({ length: 100 }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
  const block = appFailureBlock(1, null, text);
  assert.equal(block.length, 41);
  assert.equal(block[0], 'app status: exit code 1');
  assert.deepStrictEqual(block.slice(1), Array.from({ length: 40 }, (_, i) => `app: line ${61 + i}`));
});

test('appFailureBlock names the signal when the app ended by one and has no exit code', () => {
  assert.equal(appFailureBlock(null, 'SIGSEGV', '')[0], 'app status: signal SIGSEGV');
});

test('appFailureBlock says still running when neither exit code nor signal is given', () => {
  assert.equal(appFailureBlock(null, null, '')[0], 'app status: still running');
});

test('appFailureBlock gives exit code 0 as an exit code, not as still running', () => {
  assert.equal(appFailureBlock(0, null, '')[0], 'app status: exit code 0');
});

test('appFailureBlock prefixes each line of a short log, and a log of no text gives only the status line', () => {
  assert.deepStrictEqual(appFailureBlock(1, null, 'a\nb\nc\n'), ['app status: exit code 1', 'app: a', 'app: b', 'app: c']);
  assert.deepStrictEqual(appFailureBlock(1, null, ''), ['app status: exit code 1']);
});

test('the root package.json names lib/backend/electron-main.js as its main', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.main, 'lib/backend/electron-main.js');
});

test('electronLaunchArguments gives the application folder first, then the plugin argument, then the debug port, the profile and no-sandbox', () => {
  assert.deepStrictEqual(
    reads.electronLaunchArguments('/app', 9341, '/p'),
    ['/app', '--plugins=local-dir:plugins', '--remote-debugging-port=9341', '--user-data-dir=/p', '--no-sandbox'],
  );
});

test('pageChoice returns the index of the first url that starts with file:// or http://127.0.0.1: when devtools and about pages come before it', () => {
  assert.equal(reads.pageChoice(['devtools://devtools/x', 'about:blank', 'http://127.0.0.1:3000/index.html']), 2);
});

test('pageChoice returns -1 for an empty array and for urls none of which starts with file:// or http://127.0.0.1:', () => {
  assert.equal(reads.pageChoice([]), -1);
  assert.equal(reads.pageChoice(['devtools://devtools/x', 'about:blank']), -1);
});

test('pageChoice returns the index of the first url that starts with file://', () => {
  assert.equal(reads.pageChoice(['devtools://devtools/x', 'file:///tmp/app/lib/frontend/index.html']), 1);
});

test('shellFailureBlock with two pages and no console lines gives the header and the two page lines and no last-messages line', () => {
  assert.deepStrictEqual(
    reads.shellFailureBlock([{ url: 'about:blank', title: '' }, { url: 'http://127.0.0.1:3000/', title: 'jawata' }], []),
    ['window check: shell not found; pages:', 'page: about:blank | ', 'page: http://127.0.0.1:3000/ | jawata'],
  );
});

test('shellFailureBlock with 25 console lines gives the header, the page lines, the last-messages line and exactly the last 20 lines prefixed console: ', () => {
  const consoleLines = Array.from({ length: 25 }, (_, i) => `log ${i + 1}`);
  const block = reads.shellFailureBlock([{ url: 'http://127.0.0.1:3000/', title: 'jawata' }], consoleLines);
  assert.deepStrictEqual(block, [
    'window check: shell not found; pages:',
    'page: http://127.0.0.1:3000/ | jawata',
    'window check: last page messages:',
    ...Array.from({ length: 20 }, (_, i) => `console: log ${6 + i}`),
  ]);
});

test('readingBlock gives the count line, then the first max entries of the list prefixed with the prefix', () => {
  assert.deepStrictEqual(reads.readingBlock('ext', ['a', 'b', 'c'], 2), ['ext count: 3', 'ext: a', 'ext: b']);
});

test('readingBlock of an empty list gives only the count line with 0', () => {
  assert.deepStrictEqual(reads.readingBlock('ext', [], 40), ['ext count: 0']);
});
