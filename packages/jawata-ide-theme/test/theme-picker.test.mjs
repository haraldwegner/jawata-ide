import { test } from 'node:test';
import assert from 'node:assert/strict';

/** Registers the theme on a fake service that records what it is given. */
async function registered() {
  const { registerJawataUltra } = await import('../src/browser/jawata-ultra-registration.js');
  const data = await import('../src/browser/jawata-ultra-data.js');
  const calls = [];
  registerJawataUltra({ registerParsedTheme: (arg) => { calls.push(arg); return null; } }, data);
  assert.equal(calls.length, 1, 'registerParsedTheme is called once');
  return calls[0];
}

test('the registered theme has the id jawata-ultra and the label jawata-ultra', async () => {
  const theme = await registered();
  assert.equal(theme.id, 'jawata-ultra');
  assert.equal(theme.label, 'jawata-ultra');
});

test('the registered description is not the label and does not repeat jawata-ultra', async () => {
  const theme = await registered();
  assert.notEqual(theme.description, theme.label);
  assert.ok(!String(theme.description ?? '').includes('jawata-ultra'), 'the picker would show jawata-ultra twice');
});

test('the registered theme keeps uiTheme vs-dark and its three includes', async () => {
  const theme = await registered();
  assert.equal(theme.uiTheme, 'vs-dark');
  assert.deepEqual(Object.keys(theme.includes).sort(), ['./dark_modern.json', './dark_plus.json', './dark_vs.json']);
});
