// Pure readers of the welcome window check (scripts/welcome-check.mjs). Each returns `READ <name>: ok` or `READ <name>: FAIL <what was read>`.
// Pure: no page, no file, no process. welcome-check.mjs reads the window and passes the readings here.

// The two walkthroughs the welcome page must list. `required` are the step titles in order; `optional` are the steps
// Theia may add after them (the fourth chat step is hidden while the setting jawataChat.wizard is off).
export const WALKTHROUGHS = {
  chat: {
    id: 'jawataChat.start',
    title: 'Get started with jawata chat',
    required: ['Open the chat', 'Connect an agent', 'See your seats and skills'],
    optional: ['Choose your agents and languages'],
  },
  java: {
    id: 'jawataJava.start',
    title: 'Get started with jawata Java',
    required: ['Open a Java project folder', 'See your Java projects', 'Create a Java project'],
    optional: [],
  },
};

// The command ids of the steps, in step order (chat steps, then java steps).
export const WALKTHROUGH_COMMANDS = [
  'jawataChat.openChat',
  'jawataChat.connectAgent',
  'jawataChat.openAgentControl',
  'jawataChat.openWizard',
  'workbench.action.files.openFolder',
  'jawataJava.projects.focus',
  'jawataJava.createProject',
];

// The verdict line, the same shape as the readers of java-reads.mjs.
const verdict = (name, failure) => (failure === null ? `READ ${name}: ok` : `READ ${name}: FAIL ${failure}`);

// welcome-list: both walkthrough titles occur among the card titles read from the page.
export function welcomeListReading({ cardTitles }) {
  const missing = [WALKTHROUGHS.chat.title, WALKTHROUGHS.java.title].filter((title) => !cardTitles.includes(title));
  if (missing.length === 0) return verdict('welcome-list', null);
  return verdict('welcome-list', `missing the walkthrough titles ${JSON.stringify(missing)}; the titles read are ${JSON.stringify(cardTitles)}`);
}

// welcome-steps-<walkthrough>: the detail title is the walkthrough's title, and the steps are the required titles in order,
// optionally followed by the optional titles in order, with nothing else.
export function welcomeStepsReading({ walkthrough, detailTitle, stepTitles }) {
  const name = `welcome-steps-${walkthrough}`;
  const w = WALKTHROUGHS[walkthrough];
  if (!w) return verdict(name, `no walkthrough named ${walkthrough}`);
  if (detailTitle !== w.title) return verdict(name, `the detail title is "${detailTitle}", expected "${w.title}"`);

  const expected = w.required.concat(w.optional);
  const sameAs = (list) => JSON.stringify(stepTitles) === JSON.stringify(list);
  const inOrder = sameAs(w.required) || sameAs(expected);
  const missing = w.required.filter((title) => !stepTitles.includes(title));
  const unknown = stepTitles.filter((title) => !expected.includes(title));
  if (inOrder && missing.length === 0 && unknown.length === 0) return verdict(name, null);

  const problems = [];
  if (missing.length > 0) problems.push(`missing ${JSON.stringify(missing)}`);
  if (unknown.length > 0) problems.push(`unknown ${JSON.stringify(unknown)}`);
  if (!inOrder) problems.push('in the wrong order');
  return verdict(
    name,
    `expected ${JSON.stringify(w.required)}${w.optional.length > 0 ? ` then optionally ${JSON.stringify(w.optional)}` : ''}; ` +
      `read ${JSON.stringify(stepTitles)}: ${problems.join('; ')}`,
  );
}

// welcome-commands: every command id of the steps is known to Theia. `known` is null when the page could not ask Theia.
export function welcomeCommandsReading({ known }) {
  if (!Array.isArray(known)) return verdict('welcome-commands', 'no way to ask Theia which commands it knows');
  const missing = WALKTHROUGH_COMMANDS.filter((id) => !known.includes(id));
  if (missing.length === 0) return verdict('welcome-commands', null);
  return verdict('welcome-commands', `Theia does not know: ${missing.join(', ')}`);
}
