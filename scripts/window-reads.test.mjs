// The pure readers of the window check (A3): the plugins Theia deployed (from its deploy log), the window title and the command palette,
// judged against the expected plugins. The module holds no file, network or window access; the driver (window-check.mjs) feeds it what it read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  controlTitle, presentLabels, verdict, appFailureBlock,
} from './window-reads.mjs';
import * as reads from './window-reads.mjs';
import { readFileSync } from 'node:fs';

const ok = (name) => `READ ${name}: ok`;

// A deploy log as Theia writes it at --log-level=debug (the exact rendering is inferred; the readers are tolerant).
const DEPLOY_LOG = [
  'Starting the backend',
  '2026-12-26T03:09:29.462Z plugin-ext:PluginDeployerImpl DEBUG will deploy plugin pub.one with changes {"added":true} and this plugin has been resolved by local-dir',
  '2026-12-26T03:09:29.462Z core:Stopwatch INFO some other line',
  '2026-12-26T03:09:29.462Z plugin-ext:PluginDeployerImpl DEBUG will deploy plugin pub.two with changes {"added":true} and this plugin has been resolved by local-dir',
  "2026-12-26T03:09:29.462Z plugin-ext:PluginDeployerImpl DEBUG local path to deploy on remote instance [ '/app/plugins/one/extension', '/app/plugins/two/extension' ]",
  '2026-12-26T03:09:29.462Z plugin-ext:PluginDeployerImpl DEBUG local path to deploy on remote instance ["/app/plugins/one/extension","/app/plugins/two/extension"]',
  '2026-12-26T03:09:29.462Z core:Stopwatch INFO Deploy batch of 2 accepted plugins: 5.0 ms [0.718 s since backend process start]',
].join('\n');

const ROOT = '/app/plugins';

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

test('deployedPlugins reads the ids, the paths and the batch counts of the deploy lines', () => {
  const deployed = reads.deployedPlugins(DEPLOY_LOG);
  assert.deepStrictEqual(deployed.ids, ['pub.one', 'pub.two']);
  assert.deepStrictEqual(deployed.paths, [
    '/app/plugins/one/extension', '/app/plugins/two/extension',
    '/app/plugins/one/extension', '/app/plugins/two/extension',
  ]);
  assert.deepStrictEqual(deployed.batches, [2]);
});

test('deployedPlugins of a log with none of the deploy lines answers three empty arrays', () => {
  assert.deepStrictEqual(reads.deployedPlugins('nothing here\nat all'), { ids: [], paths: [], batches: [] });
});

// The deploy log of the window run as Theia printed it (sprint 28l-ide S9a, R9x): the path array runs over several lines.
const WINDOW_LOG = [
  '2026-12-26T03:32:16.396Z plugin-ext:PluginDeployerImpl DEBUG will deploy plugin jawata-chat with changes ["PluginVsCodeDirectoryHandler"] and this plugin has been resolved by LocalDirectoryPluginDeployerResolver',
  '2026-12-26T03:32:16.396Z plugin-ext:PluginDeployerImpl DEBUG will deploy plugin jawata-java with changes ["PluginVsCodeDirectoryHandler"] and this plugin has been resolved by LocalDirectoryPluginDeployerResolver',
  '2026-12-26T03:32:16.396Z plugin-ext:PluginDeployerImpl DEBUG local path to deploy on remote instance [',
  "  '/tmp/28l-ide-s9a/plugins/jawata-chat/extension',",
  "  '/tmp/28l-ide-s9a/plugins/jawata-java/extension'",
  ']',
  '2026-12-26T03:32:16.400Z core:Stopwatch INFO Deploy batch of 2 accepted plugins: 4.0 ms [0.763 s since backend process start]',
].join('\n');

test('a deploy log in the form the window run printed gives no plugin failure', () => {
  const deployed = reads.deployedPlugins(WINDOW_LOG);
  assert.deepStrictEqual(deployed.ids, ['jawata-chat', 'jawata-java']);
  assert.deepStrictEqual(deployed.paths, ['/tmp/28l-ide-s9a/plugins/jawata-chat/extension', '/tmp/28l-ide-s9a/plugins/jawata-java/extension']);
  assert.deepStrictEqual(deployed.batches, [2]);
  const expected = reads.expectedPluginIds([{ publisher: 'jawata', name: 'jawata-chat' }, { publisher: 'jawata', name: 'jawata-java' }]);
  assert.deepStrictEqual(reads.pluginsFailures(deployed, expected, '/tmp/28l-ide-s9a/plugins'), []);
});

test('an empty array printed as local path to deploy on remote instance [] gives no path', () => {
  const log = '2026-12-26T03:32:16.396Z plugin-ext:PluginDeployerImpl DEBUG local path to deploy on remote instance []';
  assert.deepStrictEqual(reads.deployedPlugins(log).paths, []);
});

test('deployLogLines answers up to ten of the lines holding will deploy plugin or Deploy batch, in log order and word for word', () => {
  const deployLine = (i) => `2026-12-26T03:32:16.396Z plugin-ext:PluginDeployerImpl DEBUG will deploy plugin p${i} with changes {"added":true}`;
  const many = ['unrelated a', ...Array.from({ length: 12 }, (_, i) => deployLine(i + 1)), 'unrelated b', 'unrelated c'];
  const first = reads.deployLogLines(many.join('\n'));
  assert.deepStrictEqual(first, many.slice(1, 11));
  assert.ok(!first.some((line) => line.includes('unrelated')), first.join('\n'));
  const two = ['unrelated a', deployLine(1), 'unrelated b', deployLine(2)];
  assert.deepStrictEqual(reads.deployLogLines(two.join('\n')), [deployLine(1), deployLine(2)]);
});

test('expectedPluginIds gives each manifest name in lower case, the form of Theia\'s will deploy plugin line', () => {
  assert.deepStrictEqual(
    reads.expectedPluginIds([{ publisher: 'Jawata', name: 'Jawata-Chat' }, { publisher: 'jawata', name: 'jawata-java' }]),
    ['jawata-chat', 'jawata-java'],
  );
});

test('pluginsFailures answers no failure when the ids equal the expected ids, the paths lie under the root and the batch equals the count', () => {
  const deployed = { ids: ['pub.one', 'pub.two'], paths: [`${ROOT}/one/extension`, `${ROOT}/two/extension`], batches: [2] };
  assert.deepStrictEqual(reads.pluginsFailures(deployed, ['pub.two', 'pub.one'], ROOT), []);
});

test('pluginsFailures names an extra id, a missing id, a path outside the root, a wrong batch and a missing batch', () => {
  const clean = { ids: ['pub.one', 'pub.two'], paths: [`${ROOT}/one`], batches: [2] };
  const extra = reads.pluginsFailures({ ...clean, ids: ['pub.one', 'pub.two', 'pub.three'] }, ['pub.one', 'pub.two'], ROOT);
  assert.ok(extra.some((r) => r.includes('pub.three')), extra.join('\n'));
  const missing = reads.pluginsFailures(clean, ['pub.one', 'pub.two', 'pub.four'], ROOT);
  assert.ok(missing.some((r) => r.includes('pub.four')), missing.join('\n'));
  const outside = reads.pluginsFailures({ ...clean, paths: ['/app/pluginsX/a'] }, ['pub.one', 'pub.two'], ROOT);
  assert.ok(outside.some((r) => r.includes('/app/pluginsX/a')), outside.join('\n'));
  const wrongBatch = reads.pluginsFailures({ ...clean, batches: [3] }, ['pub.one', 'pub.two'], ROOT);
  assert.ok(wrongBatch.length > 0, 'a batch of 3 for 2 expected plugins was not refused');
  const noBatch = reads.pluginsFailures({ ...clean, batches: [] }, ['pub.one', 'pub.two'], ROOT);
  assert.ok(noBatch.length > 0, 'a log with no batch count was not refused');
});

test('titleShowsName is true when the title contains the name, and false for another title or an empty one', () => {
  assert.equal(reads.titleShowsName('jawata-ide', 'jawata-ide'), true);
  assert.equal(reads.titleShowsName('my-folder — jawata-ide', 'jawata-ide'), true);
  assert.equal(reads.titleShowsName('Theia', 'jawata-ide'), false);
  assert.equal(reads.titleShowsName('', 'jawata-ide'), false);
});

// A reading in the shape the driver sends: the plugins it deployed, the window title and the command palette.
const goodReading = () => ({
  plugins: {
    deployed: { ids: ['jawata.chat', 'jawata.java'], paths: [`${ROOT}/a`], batches: [2] },
    expectedIds: ['jawata.chat', 'jawata.java'],
    pluginsRoot: ROOT,
  },
  title: { text: 'jawata-ide', name: 'jawata-ide' },
  palette: {
    control: { title: 'jawata Java: Show Log', rows: ['jawata Java: Show Log'] },
    forbidden: [{ label: 'Show AI Settings', rows: [] }],
  },
});

test('verdict fails nothing and reads ok for plugins, title and palette when every check holds', () => {
  const result = verdict(goodReading());
  assert.equal(result.failed, false);
  assert.deepStrictEqual(result.lines, [ok('plugins'), ok('title'), ok('palette')]);
});

test('verdict fails and names the label when a forbidden palette label is present', () => {
  const reading = goodReading();
  reading.palette.forbidden = [{ label: 'Show AI Settings', rows: ['Show AI Settings'] }];
  const result = verdict(reading);
  assert.equal(result.failed, true);
  assert.ok(result.lines.some((l) => l.startsWith('READ palette: FAIL') && l.includes('Show AI Settings')), result.lines.join('\n'));
});

test('verdict fails with READ palette: FAIL control when the control title is not found, though no forbidden label is present', () => {
  const reading = goodReading();
  reading.palette.control = { title: 'jawata Java: Show Log', rows: [] };
  const result = verdict(reading);
  assert.equal(result.failed, true);
  assert.ok(result.lines.some((l) => l.startsWith('READ palette: FAIL control')), result.lines.join('\n'));
});

test('verdict fails with READ plugins: FAIL naming the missing id when an expected plugin is not deployed', () => {
  const reading = goodReading();
  reading.plugins.deployed = { ids: ['jawata.chat'], paths: [`${ROOT}/a`], batches: [1] };
  const result = verdict(reading);
  assert.equal(result.failed, true);
  assert.ok(result.lines.some((l) => l.startsWith('READ plugins: FAIL') && l.includes('jawata.java')), result.lines.join('\n'));
});

test('verdict fails with READ title: FAIL when the window title does not contain the name', () => {
  const reading = goodReading();
  reading.title = { text: 'Theia', name: 'jawata-ide' };
  const result = verdict(reading);
  assert.equal(result.failed, true);
  assert.ok(result.lines.some((l) => l.startsWith('READ title: FAIL')), result.lines.join('\n'));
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
