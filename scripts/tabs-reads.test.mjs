import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIN_BUTTON_PX, tabsVerdict, formatConsoleLines, formatProbeLines, formatHandlerLine, formatMaximizedLine, formatDisplayLine, formatParentLines, maximizedFrom, formatReadingsLine, formatAreaMatchesLine } from './tabs-reads.mjs';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

test('tabs-check.mjs double-clicks with { count: 2 } exactly twice and never with clickCount', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const text = readFileSync(path.join(here, 'tabs-check.mjs'), 'utf8');
    assert.equal(text.split('{ count: 2 }').length - 1, 2);
    assert.equal(text.includes('clickCount'), false);
});

const good = {
    back: { width: 28, height: 28 },
    forward: { width: 28, height: 28 },
    before: false,
    afterFirst: true,
    afterSecond: false,
};

test('the minimum button size is 24 px', () => {
    assert.equal(MIN_BUTTON_PX, 24);
});

test('both buttons at 28x28, not maximized before, maximized after the first and restored after the second give four ok lines and failed false', () => {
    const v = tabsVerdict(good);
    assert.deepEqual(v.lines, [
        'READ back button: ok',
        'READ forward button: ok',
        'READ maximize: ok',
        'READ restore: ok',
    ]);
    assert.equal(v.failed, false);
});

test('a null back button gives READ back button: FAIL not found', () => {
    const v = tabsVerdict({ ...good, back: null });
    assert.equal(v.lines[0], 'READ back button: FAIL not found');
    assert.equal(v.failed, true);
});

test('a forward button of 10 x 28 gives READ forward button: FAIL size 10x28px is below 24px', () => {
    const v = tabsVerdict({ ...good, forward: { width: 10, height: 28 } });
    assert.equal(v.lines[1], 'READ forward button: FAIL size 10x28px is below 24px');
    assert.equal(v.failed, true);
});

test('the first double-click that does not maximize gives READ maximize: FAIL the first double-click did not maximize', () => {
    const v = tabsVerdict({ ...good, afterFirst: false });
    assert.equal(v.lines[2], 'READ maximize: FAIL the first double-click did not maximize');
    assert.equal(v.failed, true);
});

test('a second double-click that does not restore gives READ restore: FAIL the second double-click did not restore', () => {
    const v = tabsVerdict({ ...good, afterSecond: true });
    assert.equal(v.lines[3], 'READ restore: FAIL the second double-click did not restore');
    assert.equal(v.failed, true);
});

test('no tab to double-click gives the two no-tab FAIL lines', () => {
    const v = tabsVerdict({ ...good, before: null, afterFirst: null, afterSecond: null });
    assert.equal(v.lines[2], 'READ maximize: FAIL no tab to double-click');
    assert.equal(v.lines[3], 'READ restore: FAIL no tab to double-click');
    assert.equal(v.failed, true);
});

test('formatConsoleLines of no messages gives an empty array', () => {
    assert.deepEqual(formatConsoleLines([]), []);
});

test('one console error gives the one line console: [error] <text>', () => {
    assert.deepEqual(formatConsoleLines([{ type: 'error', text: 'Maximum update depth exceeded' }]), [
        'console: [error] Maximum update depth exceeded',
    ]);
});

test('25 console messages give exactly 20 lines, the first 20 in order, each starting with console: [', () => {
    const messages = Array.from({ length: 25 }, (_, i) => ({ type: 'error', text: `m${i}` }));
    const lines = formatConsoleLines(messages);
    assert.equal(lines.length, 20);
    for (let i = 0; i < 20; i += 1) {
        assert.equal(lines[i], `console: [error] m${i}`);
        assert.ok(lines[i].startsWith('console: ['));
    }
});

test('a text with a line break gives a line with one space in its place, and a text over 300 characters is cut to 300 and ...', () => {
    assert.equal(formatConsoleLines([{ type: 'warning', text: 'a\nb' }])[0], 'console: [warning] a b');
    assert.equal(formatConsoleLines([{ type: 'error', text: 'y'.repeat(400) }])[0], `console: [error] ${'y'.repeat(300)}...`);
});

test('formatProbeLines of no events gives the one line probe: no click or dblclick event reached the page', () => {
    assert.deepEqual(formatProbeLines([]), ['probe: no click or dblclick event reached the page']);
});

test('one dblclick event with detail 2 gives probe: dblclick detail=2 target=li#shell-tab-getting.started.widget', () => {
    assert.deepEqual(formatProbeLines([{ type: 'dblclick', detail: 2, target: 'li#shell-tab-getting.started.widget' }]), [
        'probe: dblclick detail=2 target=li#shell-tab-getting.started.widget',
    ]);
});

test('15 probe events give exactly 10 lines', () => {
    const events = Array.from({ length: 15 }, (_, i) => ({ type: 'click', detail: 1, target: `t${i}` }));
    assert.equal(formatProbeLines(events).length, 10);
});

test('tabs-check.mjs listens to console and pageerror, prints the probe and console lines, and keeps { count: 2 } exactly twice', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const text = readFileSync(path.join(here, 'tabs-check.mjs'), 'utf8');
    for (const piece of ["page.on('console'", "page.on('pageerror'", 'formatConsoleLines', 'formatProbeLines', "'dblclick'", 'elementFromPoint']) {
        assert.ok(text.includes(piece), `missing: ${piece}`);
    }
    assert.equal(text.split('{ count: 2 }').length - 1, 2);
    assert.equal(text.includes('clickCount'), false);
});

test('formatHandlerLine of null gives tab handler: no tab', () => {
    assert.equal(formatHandlerLine(null), 'tab handler: no tab');
});

test('formatHandlerLine of a function handler gives tab handler: li#shell-tab-getting.started.widget ondblclick=function', () => {
    assert.equal(
        formatHandlerLine({ target: 'li#shell-tab-getting.started.widget', ondblclick: 'function' }),
        'tab handler: li#shell-tab-getting.started.widget ondblclick=function',
    );
});

test('formatHandlerLine with ondblclick none ends with ondblclick=none', () => {
    assert.ok(formatHandlerLine({ target: 'li#x', ondblclick: 'none' }).endsWith('ondblclick=none'));
});

test('formatMaximizedLine of first with no tags gives maximized elements after first double-click: none', () => {
    assert.equal(formatMaximizedLine('first', []), 'maximized elements after first double-click: none');
});

test('formatMaximizedLine of second with two tags joins them with one space', () => {
    assert.equal(
        formatMaximizedLine('second', ['div#theia-main-content-panel.lm-DockPanel', 'div#.x']),
        'maximized elements after second double-click: div#theia-main-content-panel.lm-DockPanel div#.x',
    );
});

test('formatDisplayLine of null gives maximize display: no element, and of block gives maximize display: block', () => {
    assert.equal(formatDisplayLine(null), 'maximize display: no element');
    assert.equal(formatDisplayLine('block'), 'maximize display: block');
});

test('formatParentLines of null before and a parent after gives the two main area parent lines', () => {
    assert.deepEqual(formatParentLines(null, 'div#theia-bottom-split-panel.lm-SplitPanel'), [
        'main area parent before: none',
        'main area parent after: div#theia-bottom-split-panel.lm-SplitPanel',
    ]);
});

test('tabs-check.mjs names the four page readers and the four formatters of the FAIL lines', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const text = readFileSync(path.join(here, 'tabs-check.mjs'), 'utf8');
    for (const name of ['readTabHandler', 'readMaximizedTags', 'readMaximizeDisplay', 'readMainParent', 'formatHandlerLine', 'formatMaximizedLine', 'formatDisplayLine', 'formatParentLines']) {
        assert.ok(text.includes(name), `missing: ${name}`);
    }
});

test("tabs-check.mjs quotes 'dblclick' exactly once, in the probe listener of installProbe", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const text = readFileSync(path.join(here, 'tabs-check.mjs'), 'utf8');
    assert.equal(text.split("'dblclick'").length - 1, 1);
});

test('maximizedFrom of an empty list is null', () => {
    assert.equal(maximizedFrom([]), null);
});

test('maximizedFrom of one false is false, of one true is true', () => {
    assert.equal(maximizedFrom([false]), false);
    assert.equal(maximizedFrom([true]), true);
});

test('maximizedFrom of two elements, the second maximized, is true: two elements share the id', () => {
    assert.equal(maximizedFrom([false, true]), true);
});

test('maximizedFrom of two false elements is false', () => {
    assert.equal(maximizedFrom([false, false]), false);
});

test('formatReadingsLine of false, true, false gives the readings line', () => {
    assert.equal(formatReadingsLine(false, true, false), 'readings: before=false afterFirst=true afterSecond=false');
});

test('formatReadingsLine of false, null, undefined prints null and undefined', () => {
    assert.equal(formatReadingsLine(false, null, undefined), 'readings: before=false afterFirst=null afterSecond=undefined');
});

test('formatAreaMatchesLine of 2 gives area matches: 2', () => {
    assert.equal(formatAreaMatchesLine(2), 'area matches: 2');
});

test('tabsVerdict with the window run case judged from the flags gives four ok lines', () => {
    const v = tabsVerdict({
        back: { width: 28, height: 28 },
        forward: { width: 28, height: 28 },
        before: maximizedFrom([false]),
        afterFirst: maximizedFrom([false, true]),
        afterSecond: maximizedFrom([false]),
    });
    assert.deepEqual(v.lines, [
        'READ back button: ok',
        'READ forward button: ok',
        'READ maximize: ok',
        'READ restore: ok',
    ]);
    assert.equal(v.failed, false);
});

test('tabs-check.mjs reads the flags of every area match and prints the readings and the match count before the FAIL block', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const text = readFileSync(path.join(here, 'tabs-check.mjs'), 'utf8');
    for (const name of ['readMaximizedFlags', 'maximizedFrom(', 'formatReadingsLine(', 'formatAreaMatchesLine(']) {
        assert.ok(text.includes(name), `missing: ${name}`);
    }
    assert.equal(text.includes('function readMaximized('), false);
    assert.ok(text.indexOf('formatReadingsLine(') < text.indexOf('if (result.failed)'));
});
