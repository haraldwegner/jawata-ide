// Tests the pure readers of the welcome window check on sample values; no window, no process is started.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WALKTHROUGHS,
  WALKTHROUGH_COMMANDS,
  welcomeListReading,
  welcomeStepsReading,
  welcomeCommandsReading,
} from './welcome-reads.mjs';

const CHAT = WALKTHROUGHS.chat.title;
const JAVA = WALKTHROUGHS.java.title;
const CHAT_STEPS = ['Open the chat', 'Connect an agent', 'See your seats and skills'];
const JAVA_STEPS = ['Open a Java project folder', 'See your Java projects', 'Create a Java project'];

test('welcome-list: both walkthrough titles among extra cards pass; a missing java title fails naming it; an empty list fails', () => {
  assert.equal(welcomeListReading({ cardTitles: ['Other card', CHAT, JAVA] }), 'READ welcome-list: ok');
  assert.match(welcomeListReading({ cardTitles: [CHAT] }), /^READ welcome-list: FAIL .*Get started with jawata Java/);
  assert.match(welcomeListReading({ cardTitles: [] }), /^READ welcome-list: FAIL /);
});

test('welcome-steps-chat: the three required steps pass, and so do the four with the optional one', () => {
  assert.equal(
    welcomeStepsReading({ walkthrough: 'chat', detailTitle: CHAT, stepTitles: CHAT_STEPS }),
    'READ welcome-steps-chat: ok',
  );
  assert.equal(
    welcomeStepsReading({
      walkthrough: 'chat',
      detailTitle: CHAT,
      stepTitles: [...CHAT_STEPS, 'Choose your agents and languages'],
    }),
    'READ welcome-steps-chat: ok',
  );
});

test('welcome-steps-chat: swapped, missing, extra-unknown and another walkthrough\'s detail title each fail', () => {
  const swapped = ['Open the chat', 'See your seats and skills', 'Connect an agent'];
  assert.match(
    welcomeStepsReading({ walkthrough: 'chat', detailTitle: CHAT, stepTitles: swapped }),
    /^READ welcome-steps-chat: FAIL /,
  );
  assert.match(
    welcomeStepsReading({ walkthrough: 'chat', detailTitle: CHAT, stepTitles: ['Open the chat', 'Connect an agent'] }),
    /^READ welcome-steps-chat: FAIL /,
  );
  assert.match(
    welcomeStepsReading({ walkthrough: 'chat', detailTitle: CHAT, stepTitles: [...CHAT_STEPS, 'Something else'] }),
    /^READ welcome-steps-chat: FAIL /,
  );
  assert.match(
    welcomeStepsReading({ walkthrough: 'chat', detailTitle: JAVA, stepTitles: CHAT_STEPS }),
    /^READ welcome-steps-chat: FAIL /,
  );
});

test('welcome-steps-java: its three steps pass, two steps fail', () => {
  assert.equal(
    welcomeStepsReading({ walkthrough: 'java', detailTitle: JAVA, stepTitles: JAVA_STEPS }),
    'READ welcome-steps-java: ok',
  );
  assert.match(
    welcomeStepsReading({ walkthrough: 'java', detailTitle: JAVA, stepTitles: JAVA_STEPS.slice(0, 2) }),
    /^READ welcome-steps-java: FAIL /,
  );
});

test('welcome-commands: all seven known among others passes; two absent fail naming exactly those two; null fails with the no-way sentence', () => {
  assert.equal(
    welcomeCommandsReading({ known: [...WALKTHROUGH_COMMANDS, 'editor.action.other'] }),
    'READ welcome-commands: ok',
  );
  const missing = ['jawataChat.openWizard', 'jawataJava.createProject'];
  assert.equal(
    welcomeCommandsReading({ known: WALKTHROUGH_COMMANDS.filter((id) => !missing.includes(id)) }),
    'READ welcome-commands: FAIL Theia does not know: jawataChat.openWizard, jawataJava.createProject',
  );
  assert.equal(
    welcomeCommandsReading({ known: null }),
    'READ welcome-commands: FAIL no way to ask Theia which commands it knows',
  );
});

test('WALKTHROUGH_COMMANDS holds the seven ids in step order, and each walkthrough has its id', () => {
  assert.deepEqual(WALKTHROUGH_COMMANDS, [
    'jawataChat.openChat',
    'jawataChat.connectAgent',
    'jawataChat.openAgentControl',
    'jawataChat.openWizard',
    'workbench.action.files.openFolder',
    'jawataJava.projects.focus',
    'jawataJava.createProject',
  ]);
  assert.equal(WALKTHROUGHS.chat.id, 'jawataChat.start');
  assert.equal(WALKTHROUGHS.java.id, 'jawataJava.start');
});
