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

// The overflow value a rule body sets, or undefined when it sets none.
function overflowOf(body) {
    const match = body.match(/overflow:\s*([^;]+)/);
    return match ? match[1].trim() : undefined;
}

test('the last rule of the left side bar panel alone sets overflow clip, so the panel cannot scroll', () => {
    const own = rules(PANELS_CSS).filter(rule => rule.selector === '#theia-left-content-panel');
    assert.ok(own.length > 0, 'no rule with the selector #theia-left-content-panel alone');
    assert.equal(overflowOf(own[own.length - 1].body), 'clip', own[own.length - 1].body);
});

test('no rule after the four-area rule that names the left side bar panel sets overflow other than clip', () => {
    const all = rules(PANELS_CSS);
    const areaAt = all.findIndex(rule => AREAS.every(area => rule.selector.includes(area.selector)));
    assert.ok(areaAt >= 0, 'no rule holds the four area selectors');
    const later = all.slice(areaAt + 1).filter(rule => rule.selector.includes('#theia-left-content-panel'));
    for (const rule of later) {
        const value = overflowOf(rule.body);
        if (value !== undefined) assert.equal(value, 'clip', `${rule.selector} sets overflow ${value}`);
    }
});

test('the content panel rule keeps the icon row: min-height 0 for the panel children that are not the strip, and no min-height for the plain child selector', () => {
    const all = rules(PANELS_CSS);
    const content = all.find(rule => rule.selector === '#theia-left-content-panel > .lm-Panel:not(.theia-app-sidebar-container)');
    assert.ok(content, 'no rule for #theia-left-content-panel > .lm-Panel:not(.theia-app-sidebar-container)');
    assert.ok(/min-height:\s*0\s*(;|$)/.test(content.body), content.body);
    const plain = all.filter(rule => rule.selector.split(',').map(s => s.trim()).includes('#theia-left-content-panel > .lm-Panel'));
    for (const rule of plain) {
        assert.equal(/min-height\s*:/.test(rule.body), false, `${rule.selector} sets min-height and would shrink the icon row`);
    }
});

test('the right side bar panel has no overflow clip rule: the change is the left bar only', () => {
    const right = rules(PANELS_CSS).filter(rule => rule.selector.includes('#theia-right-content-panel'));
    for (const rule of right) {
        assert.notEqual(overflowOf(rule.body), 'clip', `${rule.selector} sets overflow clip`);
    }
});
