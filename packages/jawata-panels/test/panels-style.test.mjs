import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, RADIUS_PX, INSET_PX, PANELS_CSS } from '../src/browser/panels-style.js';

test('AREAS holds exactly the four names and selectors', () => {
    assert.deepEqual(AREAS, [
        { name: 'editor', selector: '#theia-main-content-panel' },
        { name: 'left side bar', selector: '#theia-left-side-panel' },
        { name: 'right side bar', selector: '#theia-right-side-panel' },
        { name: 'bottom panel', selector: '#theia-bottom-content-panel' },
    ]);
});

test('every selector of AREAS appears in PANELS_CSS', () => {
    for (const area of AREAS) {
        assert.ok(PANELS_CSS.includes(area.selector), `${area.selector} missing from PANELS_CSS`);
    }
});

test('PANELS_CSS holds border-radius 8px and margin 4px', () => {
    assert.equal(RADIUS_PX, 8);
    assert.equal(INSET_PX, 4);
    assert.ok(PANELS_CSS.includes(`border-radius: ${RADIUS_PX}px`));
    assert.ok(PANELS_CSS.includes(`margin: ${INSET_PX}px`));
});

test('PANELS_CSS holds no !important', () => {
    assert.equal(PANELS_CSS.includes('!important'), false);
});
