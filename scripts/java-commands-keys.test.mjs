// The chord helper of the Java window check: a chord becomes keyboard steps with one key name per press.
// The stand-in keyboard records its calls and throws for a press name holding a + like the real library does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chordSteps, pressChord } from './java-commands-keys.mjs';

// A keyboard stand-in: it records down, press and up calls; a press name with a + of more than one character throws.
function standIn() {
  const calls = [];
  return {
    calls,
    async down(key) { calls.push(['down', key]); },
    async press(key) {
      if (key.includes('+') && key.length > 1) throw new Error(`Unknown key: "${key}"`);
      calls.push(['press', key]);
    },
    async up(key) { calls.push(['up', key]); },
  };
}

test('chordSteps of Control+P is down Control, press p, up Control', () => {
  assert.deepEqual(chordSteps('Control+P'), [['down', 'Control'], ['press', 'p'], ['up', 'Control']]);
});

test('chordSteps of Control+Shift+P holds Control and Shift down and releases Shift then Control', () => {
  assert.deepEqual(chordSteps('Control+Shift+P'), [
    ['down', 'Control'], ['down', 'Shift'], ['press', 'p'], ['up', 'Shift'], ['up', 'Control'],
  ]);
});

test('chordSteps of Control+Space presses the name Space', () => {
  assert.deepEqual(chordSteps('Control+Space'), [['down', 'Control'], ['press', 'Space'], ['up', 'Control']]);
});

test('chordSteps of Control+Home presses the name Home', () => {
  assert.deepEqual(chordSteps('Control+Home'), [['down', 'Control'], ['press', 'Home'], ['up', 'Control']]);
});

test('chordSteps of Enter is one press', () => {
  assert.deepEqual(chordSteps('Enter'), [['press', 'Enter']]);
});

test('chordSteps of Hyper+P throws an error whose message starts with the chord', () => {
  assert.throws(() => chordSteps('Hyper+P'), e => e instanceof Error && e.message.startsWith('chord Hyper+P'));
});

test('chordSteps of Control+ with no key throws', () => {
  assert.throws(() => chordSteps('Control+'), e => e instanceof Error && e.message.startsWith('chord Control+'));
});

test('chordSteps of the empty chord throws', () => {
  assert.throws(() => chordSteps(''), e => e instanceof Error && e.message.startsWith('chord'));
});

test('pressChord of Control+C records down Control, press c, up Control and does not throw', async () => {
  const keyboard = standIn();
  await pressChord({ keyboard }, 'Control+C');
  assert.deepEqual(keyboard.calls, [['down', 'Control'], ['press', 'c'], ['up', 'Control']]);
});

test('pressChord never passes a name with a + to press for Control+C, Control+V, Control+P or Control+Space', async () => {
  for (const chord of ['Control+C', 'Control+V', 'Control+P', 'Control+Space']) {
    const keyboard = standIn();
    await pressChord({ keyboard }, chord);
    for (const [action, key] of keyboard.calls) {
      if (action === 'press') assert.ok(!key.includes('+'), `${chord} pressed ${key}`);
    }
  }
});

test('an error thrown by the keyboard press propagates out of pressChord', async () => {
  const keyboard = standIn();
  keyboard.press = async () => { throw new Error('boom'); };
  await assert.rejects(pressChord({ keyboard }, 'Control+C'), /boom/);
});
