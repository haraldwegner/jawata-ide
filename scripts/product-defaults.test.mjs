import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const rootText = readFileSync(path.join(here, '..', 'package.json'), 'utf8');
const root = JSON.parse(rootText);
const prefs = root.theia.frontend.config.preferences;
const deps = root.dependencies ?? {};

test('window.titleBarStyle is the string custom', () => {
    assert.equal(prefs['window.titleBarStyle'], 'custom');
});

test('workbench.tab.maximize is the boolean true', () => {
    assert.equal(prefs['workbench.tab.maximize'], true);
});

test('toolbar.showToolbar is the boolean true', () => {
    assert.equal(prefs['toolbar.showToolbar'], true);
});

test('jawataChat.screens is the boolean true', () => {
    assert.equal(prefs['jawataChat.screens'], true);
});

test('jawataChat.wizard is the boolean true', () => {
    assert.equal(prefs['jawataChat.wizard'], true);
});

test('the preferences hold no key named window.commandCenter', () => {
    assert.equal(Object.prototype.hasOwnProperty.call(prefs, 'window.commandCenter'), false);
});

test('files.enableTrash and security.workspace.trust.enabled are unchanged', () => {
    assert.equal(prefs['files.enableTrash'], false);
    assert.equal(prefs['security.workspace.trust.enabled'], false);
});

test('the root dependencies hold jawata-ide-panels and jawata-ide-brand at 0.0.0, and no @jawata/ text', () => {
    assert.equal(deps['jawata-ide-panels'], '0.0.0');
    assert.equal(deps['jawata-ide-brand'], '0.0.0');
    assert.equal(rootText.includes('@jawata/'), false);
});

test('the root dependencies hold jawata-ide-electron at 0.0.0, and the root text still holds no @jawata/', () => {
    assert.equal(deps['jawata-ide-electron'], '0.0.0');
    assert.equal(rootText.includes('@jawata/'), false);
});
