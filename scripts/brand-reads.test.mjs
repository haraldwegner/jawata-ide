import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brandVerdict } from './brand-reads.mjs';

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
