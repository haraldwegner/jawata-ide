import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const manifestText = readFileSync(path.join(here, '..', 'package.json'), 'utf8');

test('the brand package is named jawata-ide-brand', () => {
    assert.equal(JSON.parse(manifestText).name, 'jawata-ide-brand');
});

test('the manifest text contains no @jawata/ and no @theia/ai-', () => {
    assert.equal(manifestText.includes('@jawata/'), false);
    assert.equal(manifestText.includes('@theia/ai-'), false);
});

test('the theiaExtensions frontend entry names src/browser/brand-frontend-module', () => {
    const entries = JSON.parse(manifestText).theiaExtensions ?? [];
    assert.equal(entries[0].frontend, 'src/browser/brand-frontend-module');
});
