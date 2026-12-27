// Tests the pure readers of the adapter second-host window check (adapter-second-host-reads.mjs) and the text of its driver.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as reads from './adapter-second-host-reads.mjs';

const SUITE = '/tmp/28l-chat-merge/packages/vscode/out/test/host-conformance.test.js';
const MOCHA = '/tmp/28l-chat-merge/node_modules/mocha';
const RESULT = '/tmp/28l-adapter-second-host/result.json';
const FILES = () => reads.throwawayExtensionFiles({ suitePath: SUITE, mochaPath: MOCHA, resultPath: RESULT });

// The generated package.json parses, names ./extension.js as its main and activates on `*`.
test('the generated package.json parses, has main ./extension.js and the activation event *', () => {
  const pkg = JSON.parse(FILES().packageJson);
  assert.equal(pkg.main, './extension.js');
  assert.ok(pkg.activationEvents.includes('*'), 'the activation events hold *');
});

// The generated extension.js names the three paths it was given and no path under the user's cache, local, vscode or config folders.
test('the generated extension.js names each of the three paths and no path under ~/.cache, ~/.local, ~/.vscode or ~/.config', () => {
  const text = FILES().extensionJs;
  for (const path of [SUITE, MOCHA, RESULT]) assert.ok(text.includes(path), `the extension names ${path}`);
  assert.equal(/\/\.(cache|local|vscode|config)\//.test(text), false, 'the extension names a user folder');
});

// A result file with passes and no failures reads as ok with the pass count.
test('a result text with passes 6 and no failures reads as ok with 6', () => {
  const line = reads.adapterLine(reads.resultFileReading('{"passes":6,"failures":[]}'));
  assert.equal(line, 'READ adapter-second-host: ok 6 passing');
});

// A result file with a failing test reads as FAIL naming that test.
test('a result text with a failure reads as FAIL naming that test', () => {
  const title = 'the notifier gives back its subscription';
  const line = reads.adapterLine(reads.resultFileReading(JSON.stringify({ passes: 5, failures: [title] })));
  assert.ok(line.startsWith('READ adapter-second-host: FAIL'), line);
  assert.ok(line.includes(title), line);
});

// Text that is not JSON reads as FAIL naming the cause.
test('text that is not JSON reads as FAIL naming the cause', () => {
  const line = reads.adapterLine(reads.resultFileReading('not json'));
  assert.ok(line.startsWith('READ adapter-second-host: FAIL'), line);
  assert.ok(/not JSON/.test(line), line);
});

// The ok line starts with the adapter's ok prefix.
test('adapterLine of an ok reading starts with READ adapter-second-host: ok', () => {
  const line = reads.adapterLine(reads.resultFileReading('{"passes":1,"failures":[]}'));
  assert.ok(line.startsWith('READ adapter-second-host: ok'), line);
});

// The driver's text: it uses the shared launch helper and readers, writes only to /tmp, and sets none of the internal switches.
const DRIVER = () => readFileSync(new URL('./adapter-second-host-check.mjs', import.meta.url), 'utf8');

test('the driver names launchArgumentsWithPlugins, adapterLine, resultFileReading and throwawayExtensionFiles', () => {
  const text = DRIVER();
  for (const name of ['launchArgumentsWithPlugins', 'adapterLine', 'resultFileReading', 'throwawayExtensionFiles']) {
    assert.ok(text.includes(name), `the driver names ${name}`);
  }
});

test('the driver writes to no shipped plugins folder and sets no extensionDevelopmentPath or extensionTestsPath switch', () => {
  const text = DRIVER();
  assert.equal(/(writeFileSync|rmSync|cpSync|mkdirSync)\([^;]*'plugins'/.test(text), false, 'the driver writes into the shipped plugins folder');
  assert.equal(text.includes('extensionDevelopmentPath'), false, 'the driver names extensionDevelopmentPath');
  assert.equal(text.includes('extensionTestsPath'), false, 'the driver names extensionTestsPath');
});
