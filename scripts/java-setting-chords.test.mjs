// Pins that the two setting modules send their chords through pressChord, with the sender handed in through the context.
// The modules are read as text, as their own tests do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const formatter = readFileSync(new URL('./java-setting-formatter.mjs', import.meta.url), 'utf8');
const annotation = readFileSync(new URL('./java-setting-annotation.mjs', import.meta.url), 'utf8');

// The body of a top-level function: from its header to the next top-level function header.
function bodyOf(source, header) {
  const at = source.indexOf(header);
  assert.ok(at >= 0, `${header} is in the source`);
  const next = source.slice(at + 1).search(/\n(export )?(async )?function /);
  return next < 0 ? source.slice(at) : source.slice(at, at + 1 + next);
}

test('neither setting module calls keyboard.press with a chord name holding a plus sign', () => {
  const chord = /keyboard\.press\('[A-Za-z]+\+/;
  assert.equal(chord.test(formatter), false);
  assert.equal(chord.test(annotation), false);
});

test('the formatter module sends Control+P and Control+S through pressChord', () => {
  assert.ok(formatter.includes("pressChord(page, 'Control+P')"));
  assert.ok(formatter.includes("pressChord(page, 'Control+S')"));
});

test('the annotation module sends Control+P through context.pressChord', () => {
  assert.ok(annotation.includes("context.pressChord(page, 'Control+P')"));
});

test('runFormatterSetting takes pressChord out of its context and both formatAndSave calls pass it', () => {
  const body = bodyOf(formatter, 'export async function runFormatterSetting(');
  assert.ok(body.includes('pressChord } = context'), 'pressChord is taken from the context');
  const calls = body.match(/formatAndSave\(\{[^}]*\}\)/g) ?? [];
  assert.equal(calls.length, 2, 'two formatAndSave calls');
  for (const call of calls) assert.ok(call.includes('pressChord'), `call passes pressChord: ${call}`);
});

test('formatAndSave names pressChord in its parameters', () => {
  assert.match(formatter, /async function formatAndSave\(\{[^}]*\bpressChord\b[^}]*\}\)/);
});
