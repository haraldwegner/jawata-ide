// The pure readers of the window check (A3): what the extension list, About and the command palette show, judged against the
// expected names. The module holds no file, network or window access; the driver (window-check.mjs) feeds it what it read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  expectedExtensionNames, missingNames, aboutShowsName, controlTitle, presentLabels, verdict,
} from './window-reads.mjs';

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
