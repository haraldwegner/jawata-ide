import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const iconPath = path.join(here, '..', '..', '..', 'resources', 'icons', 'icon.png');
const modulePath = path.join(here, '..', 'src', 'browser', 'brand-mark-data.js');
const PREFIX = 'data:image/png;base64,';

test('MARK_DATA_URI starts with the PNG data prefix and decodes to the bytes of resources/icons/icon.png', async () => {
    const { MARK_DATA_URI } = await import('../src/browser/brand-mark-data.js');
    assert.ok(MARK_DATA_URI.startsWith(PREFIX), 'the data URI has no PNG prefix');
    const bytes = Buffer.from(MARK_DATA_URI.slice(PREFIX.length), 'base64');
    assert.deepEqual([...bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.ok(bytes.equals(readFileSync(iconPath)), 'the decoded bytes differ from icon.png');
});

test('BRAND.markSvg holds no text element and draws the data URI', async () => {
    const { BRAND } = await import('../src/browser/brand.js');
    const { MARK_DATA_URI } = await import('../src/browser/brand-mark-data.js');
    assert.equal(BRAND.markSvg.includes('<text'), false, 'the mark still holds a text element');
    assert.ok(BRAND.markSvg.includes(MARK_DATA_URI), 'the mark does not draw the data URI');
});

test('BRAND_CSS holds a rule for #theia\\:icon with the data URI and no-repeat', async () => {
    const { BRAND_CSS } = await import('../src/browser/brand.js');
    const { MARK_DATA_URI } = await import('../src/browser/brand-mark-data.js');
    const at = BRAND_CSS.indexOf('#theia\\:icon');
    assert.ok(at >= 0, 'no rule for #theia\\:icon');
    const rule = BRAND_CSS.slice(at, BRAND_CSS.indexOf('}', at));
    assert.ok(rule.includes(MARK_DATA_URI), 'the rule does not hold the data URI');
    assert.ok(rule.includes('no-repeat'), 'the rule does not say no-repeat');
});

test('versionLine answers the empty string for 0.0.0, empty and missing, and Version: 1.2.3 for 1.2.3', async () => {
    const brand = await import('../src/browser/brand.js');
    assert.equal(typeof brand.versionLine, 'function', 'versionLine is not exported');
    assert.equal(brand.versionLine('0.0.0'), '');
    assert.equal(brand.versionLine(''), '');
    assert.equal(brand.versionLine(undefined), '');
    assert.equal(brand.versionLine('1.2.3'), 'Version: 1.2.3');
});

test('the frontend module holds no call of the extension list and holds versionLine', () => {
    const moduleText = readFileSync(path.join(here, '..', 'src', 'browser', 'brand-frontend-module.js'), 'utf8');
    assert.equal(moduleText.includes('extensionsInfos'), false, 'the module still reads the extension list');
    assert.ok(moduleText.includes('versionLine'), 'the module does not show versionLine');
});

test('JawataGettingStartedWidget defines renderVersion, draws it through versionLine and does not call super.renderVersion', () => {
  const moduleText = readFileSync(path.join(here, '..', 'src', 'browser', 'brand-frontend-module.js'), 'utf8');
  const at = moduleText.indexOf('class JawataGettingStartedWidget');
  assert.ok(at >= 0, 'the module has no class JawataGettingStartedWidget');
  const body = moduleText.slice(at);
  const renderAt = body.indexOf('renderVersion()');
  assert.ok(renderAt >= 0, 'JawataGettingStartedWidget does not define renderVersion');
  const renderBody = body.slice(renderAt);
  assert.ok(renderBody.includes('versionLine('), 'renderVersion does not draw its text through versionLine');
  assert.equal(renderBody.includes('super.renderVersion'), false, 'renderVersion calls super.renderVersion, so the version line shows for 0.0.0');
});
