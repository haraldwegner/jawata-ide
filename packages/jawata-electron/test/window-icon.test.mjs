import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { withAbsoluteIcon } from '../src/electron-main/window-icon.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const moduleText = readFileSync(path.join(here, '..', 'src', 'electron-main', 'jawata-electron-main-module.js'), 'utf8');

test('a relative string icon is resolved against the project path and every other option is kept', () => {
  const out = withAbsoluteIcon({ icon: 'resources/icons/icon.png', width: 800, show: true }, '/proj');
  assert.deepEqual(out, { icon: path.resolve('/proj', 'resources/icons/icon.png'), width: 800, show: true });
});

test('an absolute icon path is returned unchanged', () => {
  const out = withAbsoluteIcon({ icon: '/abs/icon.png' }, '/proj');
  assert.equal(out.icon, '/abs/icon.png');
});

test('options with no icon key come back with the same keys and values', () => {
  const out = withAbsoluteIcon({ width: 800 }, '/proj');
  assert.deepEqual(out, { width: 800 });
  assert.equal('icon' in out, false);
});

test('options whose icon is not a string come back unchanged', () => {
  const out = withAbsoluteIcon({ icon: 5, width: 800 }, '/proj');
  assert.deepEqual(out, { icon: 5, width: 800 });
});

test('the options given are not mutated: the answer is a new object when the icon is resolved', () => {
  const given = { icon: 'resources/icons/icon.png' };
  const out = withAbsoluteIcon(given, '/proj');
  assert.notEqual(out, given);
  assert.equal(given.icon, 'resources/icons/icon.png');
});

test('the module text contains getDefaultOptions, withAbsoluteIcon, super.getDefaultOptions() and THEIA_APP_PROJECT_PATH', () => {
  for (const text of ['getDefaultOptions', 'withAbsoluteIcon', 'super.getDefaultOptions()', 'THEIA_APP_PROJECT_PATH']) {
    assert.ok(moduleText.includes(text), `the electron main module names ${text}`);
  }
});
