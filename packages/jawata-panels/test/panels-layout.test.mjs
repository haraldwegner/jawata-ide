import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyPanelSpacing, SPLIT_PANEL_IDS } from '../src/browser/panels-layout.js';
import { GAP_PX } from '../src/browser/panels-style.js';

function splitTree() {
    return {
        id: 'theia-app-shell',
        layout: {
            widgets: [
                { id: 'theia-top-panel' },
                {
                    id: 'theia-left-right-split-panel',
                    layout: {
                        spacing: 0,
                        widgets: [
                            { id: 'theia-left-content-panel' },
                            { id: 'theia-bottom-split-panel', layout: { spacing: 0, widgets: [] } },
                        ],
                    },
                },
            ],
        },
    };
}

test('applyPanelSpacing sets spacing 8 on both split panels and lists them parent first', () => {
    const tree = splitTree();
    const listed = applyPanelSpacing(tree);
    assert.equal(tree.layout.widgets[1].layout.spacing, 8);
    assert.equal(tree.layout.widgets[1].layout.widgets[1].layout.spacing, 8);
    assert.deepEqual(listed, ['theia-left-right-split-panel', 'theia-bottom-split-panel']);
});

test('a widget with a layout and another id keeps its spacing', () => {
    const tree = {
        id: 'theia-app-shell',
        layout: {
            widgets: [
                { id: 'theia-left-content-panel', layout: { spacing: 0, widgets: [] } },
            ],
        },
    };
    applyPanelSpacing(tree);
    assert.equal(tree.layout.widgets[0].layout.spacing, 0);
});

test('widgets without a layout and layouts whose widgets is not an array are walked without throwing', () => {
    const tree = {
        id: 'theia-app-shell',
        layout: {
            widgets: [
                { id: 'theia-top-panel' },
                { id: 'theia-dock', layout: { tabBars: [] } },
                { id: 'theia-left-right-split-panel', layout: { spacing: 0, widgets: 'not an array' } },
            ],
        },
    };
    assert.doesNotThrow(() => applyPanelSpacing(tree));
    assert.equal(tree.layout.widgets[2].layout.spacing, 8);
});

test('a second argument sets that spacing instead', () => {
    const tree = splitTree();
    applyPanelSpacing(tree, 12);
    assert.equal(tree.layout.widgets[1].layout.spacing, 12);
    assert.equal(tree.layout.widgets[1].layout.widgets[1].layout.spacing, 12);
});

test('a tree holding only the bottom split panel lists only that panel', () => {
    const bottom = { id: 'theia-bottom-split-panel', layout: { spacing: 0, widgets: [] } };
    const listed = applyPanelSpacing({ id: 'theia-app-shell', layout: { widgets: [bottom] } });
    assert.deepEqual(listed, ['theia-bottom-split-panel']);
    assert.equal(bottom.layout.spacing, 8);
});

test('a node reachable twice is set and listed once', () => {
    const bottom = { id: 'theia-bottom-split-panel', layout: { spacing: 0, widgets: [] } };
    const root = {
        id: 'theia-app-shell',
        layout: {
            widgets: [
                bottom,
                { id: 'theia-left-right-split-panel', layout: { spacing: 0, widgets: [bottom] } },
            ],
        },
    };
    const listed = applyPanelSpacing(root);
    assert.deepEqual(listed, ['theia-bottom-split-panel', 'theia-left-right-split-panel']);
    assert.equal(bottom.layout.spacing, 8);
});

test('the frontend module holds the layout hook, the spacing call and both stylesheets', () => {
    const text = readFileSync(new URL('../src/browser/panels-frontend-module.js', import.meta.url), 'utf8');
    for (const word of ['onDidInitializeLayout', 'applyPanelSpacing', 'FrontendApplicationContribution', 'PANELS_CSS', 'TOOLBAR_CSS']) {
        assert.ok(text.includes(word), `${word} missing from panels-frontend-module.js`);
    }
});

test('SPLIT_PANEL_IDS is the outer split panel and the bottom split panel', () => {
    assert.deepEqual(SPLIT_PANEL_IDS, ['theia-left-right-split-panel', 'theia-bottom-split-panel']);
    assert.equal(GAP_PX, 8);
});
