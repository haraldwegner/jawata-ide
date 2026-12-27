// Chords for the browser driver: a chord such as Control+Shift+P is sent as down, press, up steps, one key name per press.
// The modifiers a chord may name; any other part before the key is refused.
const MODIFIERS = ['Control', 'Shift', 'Alt', 'Meta'];

/**
 * Splits a chord into the keyboard steps that send it.
 *
 * @param {string} chord the chord, modifiers and key joined by +
 * @returns {Array<[string, string]>} the steps, each an action (down, press or up) and a key name
 */
export function chordSteps(chord) {
  if (typeof chord !== 'string' || chord === '') {
    throw new Error(`chord "${chord}" is empty`);
  }
  const parts = chord.split('+');
  const key = parts[parts.length - 1];
  if (key === '') {
    throw new Error(`chord ${chord} has no key`);
  }
  const modifiers = parts.slice(0, -1);
  for (const modifier of modifiers) {
    if (!MODIFIERS.includes(modifier)) {
      throw new Error(`chord ${chord} has the modifier ${modifier}, which is not one of ${MODIFIERS.join(', ')}`);
    }
  }
  const name = key.length === 1 ? key.toLowerCase() : key;
  return [
    ...modifiers.map(modifier => ['down', modifier]),
    ['press', name],
    ...modifiers.slice().reverse().map(modifier => ['up', modifier]),
  ];
}

/**
 * Sends a chord on a page: each step of chordSteps is awaited on the page's keyboard in order.
 *
 * @param {{ keyboard: object }} page the page whose keyboard receives the steps
 * @param {string} chord the chord to send
 * @returns {Promise<void>} resolves when every step has been sent
 */
export async function pressChord(page, chord) {
  for (const [action, name] of chordSteps(chord)) {
    await page.keyboard[action](name);
  }
}
