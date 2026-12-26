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

// The side panel of the left bar: .theia-side-panel (node_modules/@theia/core/src/browser/style/sidepanel.css lines 165-167).
// The terminal widget: .terminal-container (node_modules/@theia/terminal/src/browser/style/terminal.css lines 17-21).
// The terminal canvas border: .xterm .xterm-screen canvas (terminal.css lines 24-26).
test('a rule names the left side panel and the terminal widget and sets the editor colour', () => {
    const rule = rules(PANELS_CSS).find(r =>
        r.selector.includes('#theia-left-side-panel') && r.selector.includes('.terminal-container'));
    assert.ok(rule, 'no rule names #theia-left-side-panel and .terminal-container');
    const value = rule.body.match(/background:\s*([^;]+);/);
    assert.ok(value, rule.body);
    assert.equal(value[1].trim(), EDITOR_COLOUR);
});

test('no rule names the side panel or the terminal widget with a colour other than the editor colour or transparent', () => {
    const names = ['theia-side-panel', 'theia-left-side-panel', '.terminal-container'];
    for (const rule of rules(PANELS_CSS)) {
        if (!names.some(name => rule.selector.includes(name))) continue;
        const values = [...rule.body.matchAll(/background(?:-color)?:\s*([^;]+);/g)].map(m => m[1].trim());
        for (const value of values) {
            assert.ok(value === EDITOR_COLOUR || value === 'transparent', `${rule.selector}: ${value}`);
        }
    }
});

test('a rule names the terminal canvas and sets its border to the editor colour', () => {
    const rule = rules(PANELS_CSS).find(r => r.selector.endsWith('.xterm-screen canvas'));
    assert.ok(rule, 'no rule names .xterm .xterm-screen canvas');
    const value = rule.body.match(/border:\s*1px solid\s*([^;]+);/);
    assert.ok(value, rule.body);
    assert.equal(value[1].trim(), EDITOR_COLOUR);
});

const CANVAS_SELECTOR = '#theia-bottom-content-panel .xterm .xterm-screen canvas';
const LINK_LAYER_SELECTOR = '#theia-bottom-content-panel .xterm .xterm-screen canvas.xterm-link-layer';

test('a rule removes the border of the link layer canvas', () => {
    const rule = rules(PANELS_CSS).find(r => r.selector === LINK_LAYER_SELECTOR);
    assert.ok(rule, 'no rule for the link layer canvas');
    assert.ok(rule.body.includes('border: none'), rule.body);
});

test('the link layer rule comes after the terminal canvas rule', () => {
    const list = rules(PANELS_CSS);
    const canvasAt = list.findIndex(r => r.selector === CANVAS_SELECTOR);
    const linkAt = list.findIndex(r => r.selector === LINK_LAYER_SELECTOR);
    assert.ok(canvasAt >= 0, 'no terminal canvas rule');
    assert.ok(linkAt > canvasAt, `link layer rule at ${linkAt}, canvas rule at ${canvasAt}`);
});
