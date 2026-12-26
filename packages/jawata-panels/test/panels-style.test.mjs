import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, RADIUS_PX, GAP_PX, PANELS_CSS } from '../src/browser/panels-style.js';

// The rules of PANELS_CSS as { selector, body } pairs, in the order the sheet gives them.
function rules(css) {
    return css
        .split('}')
        .map(block => block.trim())
        .filter(block => block.includes('{'))
        .map(block => {
            const at = block.indexOf('{');
            return { selector: block.slice(0, at).trim(), body: block.slice(at + 1).trim() };
        });
}

test('AREAS holds exactly the four names and selectors', () => {
    assert.deepEqual(AREAS, [
        { name: 'editor', selector: '#theia-main-content-panel' },
        { name: 'left side bar', selector: '#theia-left-content-panel' },
        { name: 'right side bar', selector: '#theia-right-content-panel' },
        { name: 'bottom panel', selector: '#theia-bottom-content-panel' },
    ]);
});

test('RADIUS_PX is 8 and GAP_PX is 8', () => {
    assert.equal(RADIUS_PX, 8);
    assert.equal(GAP_PX, 8);
});

test('the rule of the four areas has border-radius 8px and overflow hidden', () => {
    const selectors = AREAS.map(area => area.selector);
    const areaRule = rules(PANELS_CSS).find(rule => selectors.every(s => rule.selector.includes(s)));
    assert.ok(areaRule, 'no rule holds the four area selectors');
    assert.ok(areaRule.body.includes(`border-radius: ${RADIUS_PX}px`), areaRule.body);
    assert.ok(areaRule.body.includes('overflow: hidden'), areaRule.body);
});

test('the split panel rule has padding 8px', () => {
    const splitRule = rules(PANELS_CSS).find(rule => rule.selector === '#theia-left-right-split-panel');
    assert.ok(splitRule, 'no rule for #theia-left-right-split-panel');
    assert.ok(splitRule.body.includes(`padding: ${GAP_PX}px`), splitRule.body);
});

test('the app shell rule has the title bar background', () => {
    const shellRule = rules(PANELS_CSS).find(rule => rule.selector === '#theia-app-shell');
    assert.ok(shellRule, 'no rule for #theia-app-shell');
    assert.ok(shellRule.body.includes('background: var(--theia-titleBar-activeBackground'), shellRule.body);
});

test('PANELS_CSS holds no margin and no !important', () => {
    assert.equal(PANELS_CSS.includes('margin'), false);
    assert.equal(PANELS_CSS.includes('!important'), false);
});
