import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MIN_RADIUS_PX, MIN_GAP_PX, NEIGHBOURS, gapBetween, areaGaps, panelsVerdict } from './panels-reads.mjs';

const NAMES = ['editor', 'left side bar', 'right side bar', 'bottom panel'];

function allReadings(radius, clips, gap) {
    return Object.fromEntries(NAMES.map(name => [name, { radius, clips, gap }]));
}

test('(1) radius 8, clipping, gap 0 on all four give four FAIL lines for the gap and failed true', () => {
    const result = panelsVerdict(allReadings(8, true, 0));
    assert.deepEqual(result.lines, NAMES.map(name => `READ ${name}: FAIL gap 0px is below 2px`));
    assert.equal(result.failed, true);
});

test('(2) radius 8, clipping, gap 8 on all four give four ok lines and failed false', () => {
    const result = panelsVerdict(allReadings(8, true, 8));
    assert.deepEqual(result.lines, NAMES.map(name => `READ ${name}: ok`));
    assert.equal(result.failed, false);
});

test('(3) radius 8, not clipping, gap 8 give the clip failure on all four', () => {
    const result = panelsVerdict(allReadings(8, false, 8));
    assert.deepEqual(result.lines, NAMES.map(name => `READ ${name}: FAIL radius 8px does not clip the content (overflow is not hidden)`));
    assert.equal(result.failed, true);
});

test('(4) radius 0, clipping, gap 8 give the radius failure on all four', () => {
    const result = panelsVerdict(allReadings(0, true, 8));
    assert.deepEqual(result.lines, NAMES.map(name => `READ ${name}: FAIL radius 0px is below 6px`));
    assert.equal(result.failed, true);
});

test('(5) radius 6 and gap 2 give ok, both limits are inclusive', () => {
    assert.equal(MIN_RADIUS_PX, 6);
    assert.equal(MIN_GAP_PX, 2);
    const result = panelsVerdict(allReadings(6, true, 2));
    assert.deepEqual(result.lines, NAMES.map(name => `READ ${name}: ok`));
    assert.equal(result.failed, false);
});

test('(6) radius 0, not clipping, gap 0 give one line holding both problems joined by a semicolon', () => {
    const result = panelsVerdict(allReadings(0, false, 0));
    for (const line of result.lines) {
        assert.ok(line.includes('radius 0px is below 6px'), line);
        assert.ok(line.includes('gap 0px is below 2px'), line);
        assert.ok(line.includes('; '), line);
    }
    assert.equal(result.lines.length, 4);
});

test('(7) a gap of null for the bottom panel, the others fine, gives the not-measured line and failed false', () => {
    const readings = allReadings(8, true, 8);
    readings['bottom panel'] = { radius: 8, clips: true, gap: null };
    const result = panelsVerdict(readings);
    assert.equal(result.lines[3], 'READ bottom panel: ok (gap not measured: no visible neighbour)');
    assert.equal(result.failed, false);
});

test('(8) a null area and a missing key both give READ editor FAIL element not found', () => {
    const nulled = allReadings(8, true, 8);
    nulled.editor = null;
    assert.equal(panelsVerdict(nulled).lines[0], 'READ editor: FAIL element not found');
    const missing = allReadings(8, true, 8);
    delete missing.editor;
    assert.equal(panelsVerdict(missing).lines[0], 'READ editor: FAIL element not found');
});

test('(9) gapBetween measures touching, overlapping, stacked and unrelated rects, and rejects empty ones', () => {
    const a = { left: 0, top: 0, right: 100, bottom: 100 };
    const b = { left: 108, top: 0, right: 208, bottom: 100 };
    assert.equal(gapBetween(a, b), 8);
    assert.equal(gapBetween(b, a), 8);
    assert.equal(gapBetween(a, { left: 100, top: 0, right: 200, bottom: 100 }), 0);
    assert.equal(gapBetween(a, { left: 96, top: 0, right: 196, bottom: 100 }), -4);
    const above = { left: 0, top: 0, right: 100, bottom: 50 };
    const below = { left: 0, top: 70, right: 100, bottom: 120 };
    assert.equal(gapBetween(above, below), 20);
    assert.equal(gapBetween(below, above), 20);
    assert.equal(gapBetween(a, { left: 200, top: 200, right: 300, bottom: 300 }), null);
    assert.equal(gapBetween(null, a), null);
    assert.equal(gapBetween(a, { left: 0, top: 0, right: 0, bottom: 100 }), null);
});

test('(10) areaGaps gives editor 8, left side bar 8, right side bar 8 and bottom panel null', () => {
    const rects = {
        'editor': { left: 392, top: 34, right: 1032, bottom: 700 },
        'left side bar': { left: 0, top: 34, right: 384, bottom: 700 },
        'right side bar': { left: 1040, top: 34, right: 1280, bottom: 700 },
        'bottom panel': null,
    };
    assert.deepEqual(areaGaps(rects), {
        'editor': 8,
        'left side bar': 8,
        'right side bar': 8,
        'bottom panel': null,
    });
    assert.deepEqual(NEIGHBOURS.editor, ['left side bar', 'right side bar', 'bottom panel']);
});

test('(11) the panels check script reads the rects and the overflow, and holds no margin reading', () => {
    const text = readFileSync(new URL('./panels-check.mjs', import.meta.url), 'utf8');
    for (const word of ['areaGaps', 'getBoundingClientRect', 'overflowX']) {
        assert.ok(text.includes(word), `${word} missing from panels-check.mjs`);
    }
    assert.equal(text.includes('marginTop'), false);
});
