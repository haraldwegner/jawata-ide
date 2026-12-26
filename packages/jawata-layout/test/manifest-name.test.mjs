import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const layoutText = readFileSync(path.join(here, '..', 'package.json'), 'utf8');
const rootText = readFileSync(path.join(here, '..', '..', '..', 'package.json'), 'utf8');

test('the layout package is named jawata-ide-layout', () => {
    assert.equal(JSON.parse(layoutText).name, 'jawata-ide-layout');
});

test('the root package depends on jawata-ide-layout 0.0.0 and not on the old scoped name', () => {
    const deps = JSON.parse(rootText).dependencies ?? {};
    assert.equal(deps['jawata-ide-layout'], '0.0.0');
    assert.equal(Object.prototype.hasOwnProperty.call(deps, '@jawata' + '/layout'), false);
});

test('neither manifest text contains @jawata/', () => {
    assert.equal(layoutText.includes('@jawata/'), false);
    assert.equal(rootText.includes('@jawata/'), false);
});
