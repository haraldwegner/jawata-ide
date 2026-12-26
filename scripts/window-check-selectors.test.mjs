// The window check's extension reading (window-check.mjs, readExtensions) opens the built-in extensions with Theia's command
// `Show Built-in Extensions` from the command palette, and does not type a query into the extensions search box.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('./window-check.mjs', import.meta.url), 'utf8');

test("window-check.mjs opens the built-in extensions with Theia's command", () => {
  assert.ok(source.includes('Show Built-in Extensions'), 'window-check.mjs does not open the built-in extensions with the command Show Built-in Extensions');
});

test('window-check.mjs does not select by the old extensions-search-container name', () => {
  assert.ok(!source.includes('extensions-search-container'), 'window-check.mjs still names extensions-search-container');
});

test('window-check.mjs reads each extension row by its name element alone', () => {
  assert.ok(source.includes("e.querySelector('.name')"), "window-check.mjs does not read each extension row by e.querySelector('.name')");
});

test('window-check.mjs reads the About dialog including its title in .dialogBlock', () => {
  assert.ok(source.includes('.dialogBlock'), 'window-check.mjs does not name .dialogBlock, so the About reading misses the dialog title');
});

test('window-check.mjs no longer types a query into the extensions search box', () => {
  assert.ok(!source.includes('clickCount: 3'), 'window-check.mjs still clicks three times in the extensions search box');
  assert.ok(!source.includes('BUILTIN_QUERY'), 'window-check.mjs still names BUILTIN_QUERY');
});

test('window-check.mjs waits for the extension rows to load before it reads them', () => {
  assert.ok(source.includes('page.waitForSelector(SEL.extRow'), 'window-check.mjs does not wait for SEL.extRow before it reads the rows');
});
