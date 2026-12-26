import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIN_RADIUS_PX, MIN_INSET_PX, panelsVerdict } from './panels-reads.mjs';

const NAMES = ['editor', 'left side bar', 'right side bar', 'bottom panel'];

function allReadings(radius, inset) {
    return Object.fromEntries(NAMES.map(name => [name, { radius, inset }]));
}

test('four readings of radius 8 and inset 4 give four ok lines in area order and failed false', () => {
    const result = panelsVerdict(allReadings(8, 4));
    assert.deepEqual(result.lines, NAMES.map(name => `READ ${name}: ok`));
    assert.equal(result.failed, false);
});

test('a stock-Theia reading of radius 0 and inset 0 gives four FAIL lines and failed true', () => {
    const result = panelsVerdict(allReadings(0, 0));
    assert.equal(result.failed, true);
    assert.equal(result.lines.length, 4);
    for (const line of result.lines) {
        assert.ok(line.includes('radius 0px is below 6px'), line);
        assert.ok(line.includes('inset 0px is below 2px'), line);
        assert.ok(line.includes('FAIL'), line);
    }
});

test('a null editor gives READ editor FAIL element not found and the other three lines unchanged', () => {
    const readings = allReadings(8, 4);
    readings.editor = null;
    const result = panelsVerdict(readings);
    assert.equal(result.lines[0], 'READ editor: FAIL element not found');
    assert.deepEqual(result.lines.slice(1), ['READ left side bar: ok', 'READ right side bar: ok', 'READ bottom panel: ok']);
    assert.equal(result.failed, true);
});

test('radius exactly 6 and inset exactly 2 give ok, the minimum is inclusive', () => {
    assert.equal(MIN_RADIUS_PX, 6);
    assert.equal(MIN_INSET_PX, 2);
    const result = panelsVerdict(allReadings(6, 2));
    assert.deepEqual(result.lines, NAMES.map(name => `READ ${name}: ok`));
    assert.equal(result.failed, false);
});

test('a missing key gives the same line as null', () => {
    const readings = allReadings(8, 4);
    delete readings['bottom panel'];
    const missing = panelsVerdict(readings);
    const nulled = panelsVerdict({ ...allReadings(8, 4), 'bottom panel': null });
    assert.equal(missing.lines[3], nulled.lines[3]);
    assert.equal(missing.lines[3], 'READ bottom panel: FAIL element not found');
});
