// Tests the pure readers of the Screens window check on sample values; no window, no process is started.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCREEN_TABS, screenTabsReading, screenEmptyReading, screenErrorReading } from './screens-reads.mjs';

const REQUIRED = ['Dashboard', 'Memory', 'Reporting', 'Seats', 'Workflow', 'Settings', 'Help'];

test('screen-tabs: the seven required labels pass, with or without Comments', () => {
  assert.equal(SCREEN_TABS.required.length, 7);
  assert.equal(screenTabsReading({ labels: REQUIRED }), 'READ screen-tabs: ok');
  assert.equal(screenTabsReading({ labels: [...REQUIRED, 'Comments'] }), 'READ screen-tabs: ok');
});

test('screen-tabs: a missing required label fails naming that label', () => {
  const without = REQUIRED.filter((label) => label !== 'Reporting');
  assert.match(screenTabsReading({ labels: without }), /^READ screen-tabs: FAIL .*Reporting/);
});

test('screen-empty: each of the five empty-state phrases fails, a text with content passes', () => {
  const phrases = [
    'No copies yet.',
    'No rules yet.',
    'No entries in this store yet',
    'No action run yet',
    'No extra memory roots yet.',
  ];
  for (const phrase of phrases) {
    assert.match(screenEmptyReading('Memory', `header ${phrase} footer`), /^READ screen-empty: FAIL /);
  }
  assert.equal(screenEmptyReading('Memory', 'header 12 copies listed'), 'READ screen-empty: ok');
});

test('screen-error: the banner text marker fails, a clean text passes', () => {
  assert.match(
    screenErrorReading('Seats', 'banner error jawata has no screen named "Seats"'),
    /^READ screen-error: FAIL /,
  );
  assert.equal(screenErrorReading('Seats', 'Seats list 3 rows'), 'READ screen-error: ok');
});
