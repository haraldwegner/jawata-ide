import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { visibleViews, MARKDOWN_LANGUAGE, TESTING_VIEW_ID } from '../src/browser/trim-decision.js';

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const rootManifest = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
const frontend = readFileSync(new URL('../src/browser/trim-frontend-module.js', import.meta.url), 'utf8');

test('the package manifest is named jawata-ide-trim, the root dependencies hold it, and neither manifest holds @jawata/', () => {
  assert.equal(manifest.name, 'jawata-ide-trim');
  assert.equal(rootManifest.dependencies['jawata-ide-trim'], '0.0.0');
  assert.ok(!JSON.stringify(manifest).includes('@jawata/'), 'the package manifest holds @jawata/');
  assert.ok(!JSON.stringify(rootManifest).includes('@jawata/'), 'the root manifest holds @jawata/');
});

test('the root dependencies hold neither @theia/collaboration nor @theia/memory-inspector', () => {
  assert.equal(rootManifest.dependencies['@theia/collaboration'], undefined);
  assert.equal(rootManifest.dependencies['@theia/memory-inspector'], undefined);
});

test('visibleViews given a list with the Testing view answers the other ids in their order, and a list without it answers the list unchanged', () => {
  assert.deepEqual(visibleViews([TESTING_VIEW_ID, 'explorer-view-container', 'scm-view-container']), ['explorer-view-container', 'scm-view-container']);
  assert.deepEqual(visibleViews(['explorer-view-container', 'scm-view-container']), ['explorer-view-container', 'scm-view-container']);
});

test('MARKDOWN_LANGUAGE has the id markdown, the name Markdown and the extensions .md and .markdown', () => {
  assert.equal(MARKDOWN_LANGUAGE.id, 'markdown');
  assert.equal(MARKDOWN_LANGUAGE.name, 'Markdown');
  assert.deepEqual(MARKDOWN_LANGUAGE.extensions, ['.md', '.markdown']);
});

test('the frontend module calls the Monaco register for the Markdown language and uses visibleViews', () => {
  assert.ok(frontend.includes('languages.register('), 'the module does not register the language');
  assert.ok(frontend.includes('visibleViews('), 'the module does not use visibleViews');
});
