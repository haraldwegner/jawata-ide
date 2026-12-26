import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const manifestText = readFileSync(path.join(here, '..', 'package.json'), 'utf8');

test('the panels package is named jawata-ide-panels', () => {
    assert.equal(JSON.parse(manifestText).name, 'jawata-ide-panels');
});

test('the manifest text contains no @jawata/ and no @theia/ai-', () => {
    assert.equal(manifestText.includes('@jawata/'), false);
    assert.equal(manifestText.includes('@theia/ai-'), false);
});

test('the theiaExtensions frontend entry names src/browser/panels-frontend-module', () => {
    const entries = JSON.parse(manifestText).theiaExtensions ?? [];
    assert.equal(entries[0].frontend, 'src/browser/panels-frontend-module');
});
