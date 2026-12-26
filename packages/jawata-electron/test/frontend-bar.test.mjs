import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { platformOf, titleBarPlan } from '../src/electron-browser/title-bar-plan.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const planPath = path.join(here, '..', 'src', 'electron-browser', 'title-bar-plan.js');
const modulePath = path.join(here, '..', 'src', 'electron-browser', 'jawata-electron-frontend-module.js');
const planText = readFileSync(planPath, 'utf8');
const moduleText = readFileSync(modulePath, 'utf8');
const PLATFORMS = ['darwin', 'win32', 'linux'];

test('with the custom style and no menu bar, the plan has a custom title bar on every platform', () => {
    for (const platform of PLATFORMS) {
        assert.equal(titleBarPlan({ style: 'custom', platform, hasMenuBar: false }).customTitleBar, true, platform);
    }
});

test('with the custom style and no menu bar, the native menu is on for darwin only (Theia behaviour on win32 and linux)', () => {
    assert.equal(titleBarPlan({ style: 'custom', platform: 'darwin', hasMenuBar: false }).nativeMenu, true);
    assert.equal(titleBarPlan({ style: 'custom', platform: 'win32', hasMenuBar: false }).nativeMenu, false);
    assert.equal(titleBarPlan({ style: 'custom', platform: 'linux', hasMenuBar: false }).nativeMenu, false);
});

test('with the custom style and a menu bar, there is no custom title bar and the native menu is on, on every platform', () => {
    for (const platform of PLATFORMS) {
        const plan = titleBarPlan({ style: 'custom', platform, hasMenuBar: true });
        assert.equal(plan.customTitleBar, false, platform);
        assert.equal(plan.nativeMenu, true, platform);
    }
});

test('with the native style there is no custom title bar and the native menu is on, on every platform, whatever the menu bar', () => {
    for (const platform of PLATFORMS) {
        for (const hasMenuBar of [true, false]) {
            const plan = titleBarPlan({ style: 'native', platform, hasMenuBar });
            assert.equal(plan.customTitleBar, false, `${platform} ${hasMenuBar}`);
            assert.equal(plan.nativeMenu, true, `${platform} ${hasMenuBar}`);
        }
    }
});

test('platformOf reads the navigator text: Mac gives darwin, Win gives win32, anything else gives linux', () => {
    assert.equal(platformOf('MacIntel'), 'darwin');
    assert.equal(platformOf('Macintosh'), 'darwin');
    assert.equal(platformOf('Win32'), 'win32');
    assert.equal(platformOf('Linux x86_64'), 'linux');
    assert.equal(platformOf(''), 'linux');
    assert.equal(platformOf(undefined), 'linux');
});

test('the frontend module text rebinds ElectronMenuContribution to a subclass with setMenu, the plan and the two title bar calls', () => {
    for (const piece of [
        'rebind(ElectronMenuContribution)',
        'extends ElectronMenuContribution',
        'setMenu(app)',
        'titleBarPlan',
        'platformOf',
        'navigator.platform',
        'createCustomTitleBar',
        'hideTopPanel',
        'decorate(injectable()',
        'decorate(inject(ElectronMainMenuFactory)',
    ]) {
        assert.ok(moduleText.includes(piece), `missing: ${piece}`);
    }
});

test('the frontend module imports ElectronMenuContribution and ElectronMainMenuFactory from the Theia electron-browser menu files', () => {
    assert.match(moduleText, /import\s*\{[^}]*\bElectronMenuContribution\b[^}]*\}\s*from\s*'@theia\/core\/lib\/electron-browser\/menu\/electron-menu-contribution'/);
    assert.match(moduleText, /import\s*\{[^}]*\bElectronMainMenuFactory\b[^}]*\}\s*from\s*'@theia\/core\/lib\/electron-browser\/menu\/electron-main-menu-factory'/);
});

test('neither new file holds an operating-system branch word', () => {
    for (const text of [planText, moduleText]) {
        for (const forbidden of ['isOSX', 'isWindows', 'isLinux', 'process.platform', 'os.platform(']) {
            assert.equal(text.includes(forbidden), false, `forbidden: ${forbidden}`);
        }
    }
});

test('the frontend module rebinds FileDialogService to DefaultFileDialogService after its ContainerModule opens', () => {
    const rebind = moduleText.indexOf('rebind(FileDialogService).toService(DefaultFileDialogService)');
    assert.ok(rebind >= 0, 'missing: rebind(FileDialogService).toService(DefaultFileDialogService)');
    assert.ok(rebind > moduleText.indexOf('export default new ContainerModule'), 'the rebind must sit inside the ContainerModule');
});

test('the frontend module imports FileDialogService and DefaultFileDialogService from the Theia file-dialog-service file', () => {
    assert.match(moduleText, /import\s*\{[^}]*\bFileDialogService\b[^}]*\}\s*from\s*'@theia\/filesystem\/lib\/browser\/file-dialog\/file-dialog-service'/);
    assert.match(moduleText, /import\s*\{[^}]*\bDefaultFileDialogService\b[^}]*\}\s*from\s*'@theia\/filesystem\/lib\/browser\/file-dialog\/file-dialog-service'/);
});

test('the manifest lists @theia/filesystem at 1.78.1 so this module loads after Theia\'s electron file dialog module', () => {
    const pkg = JSON.parse(readFileSync(path.join(here, '..', 'package.json'), 'utf8'));
    assert.equal(pkg.dependencies['@theia/filesystem'], '1.78.1', 'the dependency makes the module load after the electron file dialog module');
});

test('the frontend module holds neither THEIA_ELECTRON_DISABLE_NATIVE_ELEMENTS nor process.env', () => {
    assert.equal(moduleText.includes('THEIA_ELECTRON_DISABLE_NATIVE_ELEMENTS'), false);
    assert.equal(moduleText.includes('process.env'), false);
});
