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

// The colour of the editor area in Theia 1.78.1 (node_modules/@theia/core/src/browser/style/tabs.css line 68).
const EDITOR_COLOUR = 'var(--theia-editor-background)';

test('a rule names the left side bar and the bottom panel together and sets a background colour', () => {
    const colourRule = rules(PANELS_CSS).find(rule =>
        rule.selector.includes('#theia-left-content-panel') && rule.selector.includes('#theia-bottom-content-panel') && /background(-color)?:/.test(rule.body));
    assert.ok(colourRule, 'no rule names both #theia-left-content-panel and #theia-bottom-content-panel');
    assert.ok(/background(-color)?:/.test(colourRule.body), colourRule.body);
});

test('the colour of that rule is the editor area colour var(--theia-editor-background)', () => {
    const colourRule = rules(PANELS_CSS).find(rule =>
        rule.selector.includes('#theia-left-content-panel') && rule.selector.includes('#theia-bottom-content-panel') && /background(-color)?:/.test(rule.body));
    assert.ok(colourRule, 'no rule names both #theia-left-content-panel and #theia-bottom-content-panel');
    const value = colourRule.body.match(/background(?:-color)?:\s*([^;]+);/);
    assert.ok(value, colourRule.body);
    assert.equal(value[1].trim(), EDITOR_COLOUR);
});

test('the radius and gap rules are still in the text', () => {
    const selectors = AREAS.map(area => area.selector);
    const areaRule = rules(PANELS_CSS).find(rule => selectors.every(s => rule.selector.includes(s)));
    assert.ok(areaRule, 'no rule holds the four area selectors');
    assert.ok(areaRule.body.includes(`border-radius: ${RADIUS_PX}px`), areaRule.body);
    const splitRule = rules(PANELS_CSS).find(rule => rule.selector === '#theia-left-right-split-panel');
    assert.ok(splitRule, 'no rule for #theia-left-right-split-panel');
    assert.ok(splitRule.body.includes(`padding: ${GAP_PX}px`), splitRule.body);
});
