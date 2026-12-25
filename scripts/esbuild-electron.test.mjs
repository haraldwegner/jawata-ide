// The esbuild build of the app (esbuild.mjs) carries the electron target: its import of the electron options, its context, the
// watch of that context and the rebuild and dispose of it. The test reads esbuild.mjs as text and checks the four lines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../esbuild.mjs', import.meta.url), 'utf8');
const lines = source.split('\n').map((l) => l.trim());

test('esbuild.mjs imports electronOptions from gen-esbuild.electron.mjs', () => {
  const expected = "import { electronOptions } from './gen-esbuild.electron.mjs';";
  assert.ok(lines.includes(expected), `esbuild.mjs is missing the line: ${expected}`);
});

test('esbuild.mjs creates the electron context with esbuild.context(electronOptions)', () => {
  const expected = 'const electronContext = await esbuild.context(electronOptions);';
  assert.ok(lines.includes(expected), `esbuild.mjs is missing the line: ${expected}`);
});

test('esbuild.mjs watches the electron context', () => {
  const expected = 'electronContext.watch(),';
  assert.ok(lines.includes(expected), `esbuild.mjs is missing the line: ${expected}`);
});

test('esbuild.mjs rebuilds the electron context and then disposes it, the dispose line directly after the rebuild line', () => {
  const rebuild = 'await electronContext.rebuild();';
  const dispose = 'await electronContext.dispose();';
  const at = lines.indexOf(rebuild);
  assert.ok(at >= 0, `esbuild.mjs is missing the line: ${rebuild}`);
  assert.equal(lines[at + 1], dispose, `esbuild.mjs is missing the line ${dispose} directly after ${rebuild}`);
});
