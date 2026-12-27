// The stand-in studio of the C5 window check (s10p): a copy of the shape of scripts/screens-standin.mjs's main, with one change.
// Its one seat is switchable: it has a command and is deployable, so the Seats row draws its command switch (SeatsView.svelte lines 420-430).
// Its seat change is refused by the stand-in engine, which has no answer for seatChange: screens-standin.mjs answers an unknown method
// with the JSON-RPC error `the stand-in engine has no answer for <method>` (screens-standin.mjs line 139), used here as it is.
// Everything else is imported from screens-standin.mjs, which is not edited.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EDITOR_PROMPT_MARKER,
  answersFor as standInAnswers,
  doorAnswersOf,
  handoffTextOf,
  startDoor,
  startEngine,
} from './screens-standin.mjs';

/** The command the switchable seat shows on its row. */
export const SEAT_COMMAND = '/standin';
/** The reason the stand-in engine answers the seat change with, as its error message. */
export const REFUSAL_REASON = 'the stand-in engine has no answer for seatChange';

/**
 * The stand-in's answers, as screens-standin.mjs gives them, with the one seat made switchable.
 *
 * @param {string} handoffDir
 */
export function answersFor(handoffDir) {
  const answers = standInAnswers(handoffDir);
  answers.seatsView = {
    ...answers.seatsView,
    seats: answers.seatsView.seats.map((seat) => ({ ...seat, command: SEAT_COMMAND, deployable: true })),
  };
  return answers;
}

/** The lowercase hex SHA-256 of the folder strings, as screens-standin.mjs's handoffId computes it. */
function handoffId(list) {
  const sorted = list.map((f) => Buffer.from(f, 'utf8')).sort(Buffer.compare);
  const joined = Buffer.concat(sorted.flatMap((b, i) => (i === 0 ? [b] : [Buffer.from('\n'), b])));
  return createHash('sha256').update(joined).digest('hex');
}

/** Starts the door and the engine with the switchable seat, writes the handoff files, and ends after 600 seconds. */
async function main(argv) {
  const [handoffDir, breakName, ...rest] = argv;
  const folders = [];
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i] === '--editor-folder' && rest[i + 1] !== undefined) folders.push(rest[i + 1]);
  }
  if (!handoffDir || breakName !== 'none') {
    console.error('usage: s10p-standin.mjs <handoffDir> none [--editor-folder <folder> ...]');
    process.exit(2);
  }
  mkdirSync(handoffDir, { recursive: true });
  const answers = answersFor(handoffDir);
  const doorKey = randomBytes(24).toString('hex');
  const engineKey = randomBytes(24).toString('hex');
  const promptState = { on: false };
  const door = await startDoor({ key: doorKey, answers: doorAnswersOf(answers, () => promptState.on) });
  const engine = await startEngine({ key: engineKey, answers: { knowledgeStatus: answers.knowledgeStatus, experienceVerb: answers.experienceVerb, fieldStatus: answers.fieldStatus, seatsView: answers.seatsView, brainsStatus: answers.brainsStatus, conversationBrains: answers.conversationBrains, conversationModels: answers.conversationModels } });
  writeFileSync(join(handoffDir, 'studio-door.json'), JSON.stringify({ url: door.url, key: doorKey }));
  writeFileSync(join(handoffDir, `${handoffId(folders)}.json`), handoffTextOf({ folders, workspace: 'standin-workspace', url: engine.url, key: engineKey, state: 'ready', message: '' }));
  writeFileSync(join(handoffDir, 'stand-in.pid'), String(process.pid));
  const promptPoll = setInterval(() => {
    if (!promptState.on && existsSync(join(handoffDir, EDITOR_PROMPT_MARKER))) {
      promptState.on = true;
      door.notify('jawata://editor-prompts-changed', {});
    }
  }, 300);
  promptPoll.unref();
  setTimeout(async () => {
    clearInterval(promptPoll);
    await door.close();
    await engine.close();
    process.exit(0);
  }, 600000);
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  await main(process.argv.slice(2));
}
