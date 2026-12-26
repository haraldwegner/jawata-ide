import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLBAR_BUTTONS, BUTTON_RADIUS_PX, TOOLBAR_CSS } from '../src/browser/toolbar-style.js';

test('TOOLBAR_BUTTONS holds exactly the back and the forward button ids, back first', () => {
    assert.deepEqual(TOOLBAR_BUTTONS, ['textEditor.commands.go.back', 'textEditor.commands.go.forward']);
});

test('TOOLBAR_CSS holds the selector of the back button and the one of the forward button', () => {
    assert.ok(TOOLBAR_CSS.includes('.toolbar-item[data-id="textEditor.commands.go.back"]'));
    assert.ok(TOOLBAR_CSS.includes('.toolbar-item[data-id="textEditor.commands.go.forward"]'));
});

test('TOOLBAR_CSS holds border-radius 6px, min-width 28px and min-height 28px', () => {
    assert.equal(BUTTON_RADIUS_PX, 6);
    assert.ok(TOOLBAR_CSS.includes(`border-radius: ${BUTTON_RADIUS_PX}px`));
    assert.ok(TOOLBAR_CSS.includes('min-width: 28px'));
    assert.ok(TOOLBAR_CSS.includes('min-height: 28px'));
});

test('TOOLBAR_CSS holds no !important', () => {
    assert.equal(TOOLBAR_CSS.includes('!important'), false);
});
