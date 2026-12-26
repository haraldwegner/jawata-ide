import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brandVerdict, visibleText } from './brand-reads.mjs';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const good = { title: 'jawata-ide', about: 'jawata-ide 0.0.0', welcome: 'Welcome to jawata-ide Start' };

test('good readings give three ok lines and failed false', () => {
    const v = brandVerdict(good);
    assert.deepEqual(v.lines, [
        'READ title: ok',
        'READ about: ok',
        'READ welcome: ok',
    ]);
    assert.equal(v.failed, false);
});

test('a title Theia gives the title FAIL naming the title', () => {
    const v = brandVerdict({ ...good, title: 'Theia' });
    assert.equal(v.lines[0], 'READ title: FAIL the window title is "Theia", it does not hold jawata-ide');
    assert.equal(v.failed, true);
});

test('an About text without 0.0.0 gives the about FAIL naming 0.0.0', () => {
    const v = brandVerdict({ ...good, about: 'jawata-ide' });
    assert.ok(v.lines[1].startsWith('READ about: FAIL'));
    assert.ok(v.lines[1].includes('0.0.0'));
    assert.equal(v.failed, true);
});

test('a welcome text holding Building a New Extension gives the welcome FAIL', () => {
    const v = brandVerdict({ ...good, welcome: 'Welcome to jawata-ide Building a New Extension' });
    assert.ok(v.lines[2].startsWith('READ welcome: FAIL'));
    assert.equal(v.failed, true);
});

test('a null welcome gives READ welcome: FAIL not read', () => {
    const v = brandVerdict({ ...good, welcome: null });
    assert.equal(v.lines[2], 'READ welcome: FAIL not read');
    assert.equal(v.failed, true);
});

const tree = { children: [
    { text: 'Welcome to jawata-ide' },
    { text: 'Start' },
    { hidden: true, children: [ { text: 'Help' }, { text: 'Building a New Extension' } ] },
    { text: 'Version: 0.0.0' },
] };

test('the hidden Help section is left out, so the welcome text is ok', () => {
    assert.equal(visibleText(tree), 'Welcome to jawata-ide Start Version: 0.0.0');
    const v = brandVerdict({ ...good, welcome: visibleText(tree) });
    assert.equal(v.lines[2], 'READ welcome: ok');
    assert.equal(v.failed, false);
});

test('the same Help section without hidden is still caught by the welcome FAIL', () => {
    const visible = { children: [
        tree.children[0],
        tree.children[1],
        { children: [ { text: 'Help' }, { text: 'Building a New Extension' } ] },
        tree.children[3],
    ] };
    const v = brandVerdict({ ...good, welcome: visibleText(visible) });
    assert.equal(v.lines[2], 'READ welcome: FAIL holds "Building a New Extension"');
});

test('everything under a hidden node is left out, even where a child says hidden false', () => {
    assert.equal(visibleText({ children: [ { text: 'A' }, { hidden: true, children: [ { hidden: false, text: 'Secret' } ] } ] }), 'A');
});

test('text pieces are joined by one space, empty and white-space pieces are skipped, no leading or trailing space', () => {
    assert.equal(visibleText({ children: [ { text: 'a' }, { text: '' }, { text: '   ' }, { text: 'b' } ] }), 'a b');
});

test('visibleText of null or undefined is the empty string', () => {
    assert.equal(visibleText(null), '');
    assert.equal(visibleText(undefined), '');
});

test('brand-check.mjs reads the widget by its id and the visible text, not .gs-container', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const text = readFileSync(path.join(here, 'brand-check.mjs'), 'utf8');
    assert.ok(text.includes('getting.started.widget'));
    assert.ok(text.includes('visibleText'));
    assert.ok(text.includes('getComputedStyle'));
    assert.equal(text.includes('.gs-container'), false);
});
