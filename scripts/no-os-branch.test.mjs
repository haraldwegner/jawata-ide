import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { osBranchesIn, ownSourceFiles } from './no-os-branch.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, '..');

test('osBranchesIn finds process.platform in an if condition', () => {
    assert.deepEqual(osBranchesIn("if (process.platform === 'darwin') {}"), ['process.platform']);
});

test('osBranchesIn finds each OS flag in order of appearance, repeats included', () => {
    assert.deepEqual(
        osBranchesIn("import { isOSX, isWindows } from 'x'; if (isOSX) {}"),
        ['isOSX', 'isWindows', 'isOSX']
    );
});

test('osBranchesIn finds nothing in a neutral name', () => {
    assert.deepEqual(osBranchesIn("const platformName = 'neutral'"), []);
});

test('ownSourceFiles holds the layout decision file of jawata-layout', () => {
    assert.ok(
        ownSourceFiles(repoRoot).includes(
            path.join(repoRoot, 'packages', 'jawata-layout', 'src', 'browser', 'layout-decision.js')
        )
    );
});

test('no file of our own packages holds a system-specific branch', () => {
    const found = [];
    for (const file of ownSourceFiles(repoRoot)) {
        const tokens = osBranchesIn(readFileSync(file, 'utf8'));
        if (tokens.length) found.push(`${file}: ${tokens.join(', ')}`);
    }
    assert.deepEqual(found, []);
});
