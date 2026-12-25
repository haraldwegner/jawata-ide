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
