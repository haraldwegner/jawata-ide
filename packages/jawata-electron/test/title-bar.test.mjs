import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { titleBarStyleFor, usesNativeFrame } from '../src/electron-main/title-bar.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const moduleText = readFileSync(path.join(here, '..', 'src', 'electron-main', 'jawata-electron-main-module.js'), 'utf8');
const PLATFORMS = ['darwin', 'win32', 'linux'];

test('titleBarStyleFor gives custom for darwin, win32 and linux', () => {
    for (const platform of PLATFORMS) {
        assert.equal(titleBarStyleFor(platform), 'custom', platform);
    }
});

test('usesNativeFrame is false for custom on every platform (the darwin line changes)', () => {
    for (const platform of PLATFORMS) {
        assert.equal(usesNativeFrame('custom', platform), false, platform);
    }
});

test('usesNativeFrame is true for native on every platform', () => {
    for (const platform of PLATFORMS) {
        assert.equal(usesNativeFrame('native', platform), true, platform);
    }
});

test('titleBarStyleFor with no argument gives custom', () => {
    assert.equal(titleBarStyleFor(), 'custom');
});

test('the module text rebinds ElectronMainApplication to a subclass that overrides both title-bar methods and uses the two helpers', () => {
    for (const piece of [
        'rebind(ElectronMainApplication)',
        'extends ElectronMainApplication',
        'getTitleBarStyle',
        'setTitleBarStyle',
        'titleBarStyleFor',
        'usesNativeFrame',
        'decorate(injectable(',
    ]) {
        assert.ok(moduleText.includes(piece), `missing: ${piece}`);
    }
    for (const forbidden of ['isOSX', 'isWindows', 'isLinux', 'process.platform']) {
        assert.equal(moduleText.includes(forbidden), false, `forbidden: ${forbidden}`);
    }
});

test('the module text imports ElectronMainApplication from @theia/core/lib/electron-main/electron-main-application', () => {
    assert.match(moduleText, /import\s*\{[^}]*\bElectronMainApplication\b[^}]*\}\s*from\s*'@theia\/core\/lib\/electron-main\/electron-main-application'/);
});
