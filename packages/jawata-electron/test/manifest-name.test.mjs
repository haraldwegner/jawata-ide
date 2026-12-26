import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const manifestText = readFileSync(path.join(here, '..', 'package.json'), 'utf8');

test('the electron package is named jawata-ide-electron', () => {
    assert.equal(JSON.parse(manifestText).name, 'jawata-ide-electron');
});

test('the manifest text contains no @jawata/ and no @theia/ai-', () => {
    assert.equal(manifestText.includes('@jawata/'), false);
    assert.equal(manifestText.includes('@theia/ai-'), false);
});

test('the theiaExtensions electronMain entry names src/electron-main/jawata-electron-main-module', () => {
    const entries = JSON.parse(manifestText).theiaExtensions ?? [];
    assert.equal(entries[0].electronMain, 'src/electron-main/jawata-electron-main-module');
});

test('the theiaExtensions frontendElectron entry names src/electron-browser/jawata-electron-frontend-module, and electronMain is unchanged', () => {
    const entries = JSON.parse(manifestText).theiaExtensions ?? [];
    assert.equal(entries[0].frontendElectron, 'src/electron-browser/jawata-electron-frontend-module');
    assert.equal(entries[0].electronMain, 'src/electron-main/jawata-electron-main-module');
});

test('the package is an ES module and depends on @theia/core at 1.78.1', () => {
    const manifest = JSON.parse(manifestText);
    assert.equal(manifest.type, 'module');
    assert.equal(manifest.dependencies['@theia/core'], '1.78.1');
});
