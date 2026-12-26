import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { BRAND, BRAND_CSS } from '../src/browser/brand.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const rootManifest = JSON.parse(readFileSync(path.join(here, '..', '..', '..', 'package.json'), 'utf8'));

test('BRAND.name is jawata-ide and equals the application name in the root manifest', () => {
    assert.equal(BRAND.name, 'jawata-ide');
    assert.equal(BRAND.name, rootManifest.theia.frontend.config.applicationName);
});

test('BRAND.markSvg starts with <svg and ends with </svg>', () => {
    assert.ok(BRAND.markSvg.startsWith('<svg'));
    assert.ok(BRAND.markSvg.endsWith('</svg>'));
});

test('BRAND.aboutLine and BRAND.welcomeLine hold the name jawata-ide', () => {
    assert.ok(BRAND.aboutLine.includes('jawata-ide'));
    assert.ok(BRAND.welcomeLine.includes('jawata-ide'));
});

test('BRAND_CSS holds the .jawata-mark rule and the display: none rule for the help section', () => {
    assert.ok(BRAND_CSS.includes('.jawata-mark'));
    assert.ok(BRAND_CSS.includes('display: none'));
});

const moduleText = readFileSync(path.join(here, '..', 'src', 'browser', 'brand-frontend-module.js'), 'utf8');

test('the frontend module rebinds AboutDialog and GettingStartedWidget', () => {
    assert.ok(moduleText.includes('rebind(AboutDialog)'));
    assert.ok(moduleText.includes('rebind(GettingStartedWidget)'));
});

test('the frontend module draws BRAND.markSvg with the jawata-mark class', () => {
    assert.ok(moduleText.includes('BRAND.markSvg'));
    assert.ok(moduleText.includes('jawata-mark'));
});

test('the frontend module injects its style with the id jawata-brand', () => {
    assert.ok(moduleText.includes('jawata-brand'));
});

test('the frontend module holds no process.platform', () => {
    assert.equal(moduleText.includes('process.platform'), false);
});

test('no text of BRAND holds the Theia tagline or the Theia site', () => {
    const texts = [BRAND.name, BRAND.aboutLine, BRAND.welcomeLine, BRAND.markSvg, BRAND.markClass].join('\n');
    assert.equal(texts.includes('Theia - the open source'), false);
    assert.equal(texts.includes('eclipse-theia.github.io'), false);
});
