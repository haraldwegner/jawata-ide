// The window check's extension-search selector (window-check.mjs, SEL.extSearch) names Theia's search bar of the extensions view:
// the input inside .theia-vsx-extensions-search-bar, and not the old container name that matches nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('./window-check.mjs', import.meta.url), 'utf8');

test('window-check.mjs selects the extensions search input inside .theia-vsx-extensions-search-bar', () => {
  assert.ok(source.includes('.theia-vsx-extensions-search-bar input'), 'window-check.mjs is missing the selector .theia-vsx-extensions-search-bar input');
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

test('window-check.mjs clears the extensions search input with a triple click before it types', () => {
  assert.ok(source.includes('clickCount: 3'), 'window-check.mjs does not clear the search input with clickCount: 3 before it types');
});

test('window-check.mjs waits for the extension rows to load before it reads them', () => {
  assert.ok(source.includes('page.waitForSelector(SEL.extRow'), 'window-check.mjs does not wait for SEL.extRow before it reads the rows');
});
