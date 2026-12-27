// Tests the pure readers of the AI window check (scripts/ai-reads.mjs) on samples: each reader has an ok sample and a FAIL sample.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aiViewReading, aiSettingsReading, aiMenusReading, aiPaletteReading, chatReading, chatSeatsSkillsReading, ownNamesFromManifest, standInAgentSource } from './ai-reads.mjs';

// The two requests the chat sends in the recorded session R3.jsonl (lines 1 and 3), exactly as the file holds them.
const R3_REQUESTS = [
  '{"jsonrpc":"2.0","id":0,"method":"initialize","params":{"protocolVersion":1,"clientInfo":{"name":"jawata-record-engine","version":"0.0.0"},"clientCapabilities":{}}}',
  '{"jsonrpc":"2.0","id":1,"method":"session/new","params":{"cwd":"/workspace","mcpServers":[],"_meta":{"jawata/folders":["/workspace"],"jawata/window":"window-1"}}}',
];

test('the stand-in agent source starts with #! and the given node path', () => {
  assert.ok(standInAgentSource('/usr/bin/node-test').startsWith('#!/usr/bin/node-test\n'));
});

test('the stand-in agent source is at most 60 lines', () => {
  assert.ok(standInAgentSource('/usr/bin/node-test').split('\n').length <= 60);
});

test('the stand-in agent source holds jawata/group, available_commands_update, seat and skill', () => {
  const source = standInAgentSource('/usr/bin/node-test');
  for (const text of ['jawata/group', 'available_commands_update', 'seat', 'skill']) {
    assert.ok(source.includes(text), `the stand-in source lacks ${text}`);
  }
});

test('a run of the stand-in answers the two requests and sends four commands, the groups seat, seat, skill, skill', () => {
  const folder = mkdtempSync(join(tmpdir(), 'ai-stand-in-'));
  try {
    const file = join(folder, 'stand-in.mjs');
    writeFileSync(file, standInAgentSource(process.execPath));
    const run = spawnSync(process.execPath, [file], { input: R3_REQUESTS.map((line) => `${line}\n`).join(''), encoding: 'utf8' });
    assert.equal(run.status, 0);
    const messages = run.stdout.split('\n').filter((line) => line.trim() !== '').map((line) => JSON.parse(line));
    const updates = messages.filter((m) => m.method === 'session/update' && m.params?.update?.sessionUpdate === 'available_commands_update');
    assert.equal(updates.length, 1);
    const commands = updates[0].params.update.availableCommands;
    assert.equal(commands.length, 4);
    assert.deepEqual(commands.map((c) => c._meta['jawata/group']), ['seat', 'seat', 'skill', 'skill']);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('the driver ai-check.mjs writes the stand-in agent source', () => {
  const driver = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'ai-check.mjs'), 'utf8');
  assert.ok(driver.includes('standInAgentSource'), 'the driver does not name standInAgentSource');
});

// The real chat manifest, read as ai-check.mjs reads it; the names jawata's own chat contributes come from it.
const here = dirname(fileURLToPath(import.meta.url));
const REAL_MANIFEST = join(here, '..', 'plugins', 'jawata-chat', 'extension', 'package.json');
const REAL = ownNamesFromManifest(JSON.parse(readFileSync(REAL_MANIFEST, 'utf8')));
const CLEAN = ['Preferences: Open Settings (UI)'];

// A sample manifest: one command, one plugin container with one view, one view in a built-in container.
const SAMPLE = {
  contributes: {
    commands: [{ command: 'x.frob', title: 'Frobnicate agent' }],
    viewsContainers: { secondarySidebar: [{ id: 'my-control', title: 'Agent Control' }] },
    views: {
      'my-control': [{ id: 'my-view', name: 'Agent Board' }],
      explorer: [{ id: 'builtin-view', name: 'Agents Here' }],
    },
  },
};

test('ownNamesFromManifest: builds the command title, container title, view names, focus labels and toggle label from a sample', () => {
  const names = ownNamesFromManifest(SAMPLE);
  assert.deepEqual([...names].sort(), [
    'Agent Board',
    'Agent Control',
    'Agent Control: Focus on Agent Board View',
    'Agents Here',
    'Focus on Agents Here View',
    'Frobnicate agent',
    'View: Toggle Agent Control',
  ].sort());
});

test('ownNamesFromManifest: a manifest without contributes, or with none of the parts, gives an empty array and does not throw', () => {
  assert.deepEqual(ownNamesFromManifest({}), []);
  assert.deepEqual(ownNamesFromManifest({ contributes: {} }), []);
});

test('ai-palette: with the real manifest, View: Toggle Agent Control, Focus on Agents and languages View and jawata chat: Open Chat Panel pass', () => {
  assert.equal(
    aiPaletteReading({
      queryAi: [],
      queryAgent: ['View: Toggle Agent Control', 'Focus on Agents and languages View', 'jawata chat: Open Chat Panel'],
      control: CLEAN,
      ownNames: REAL,
    }),
    'READ ai-palette: ok',
  );
});

test('ai-palette: a planted forbidden Theia AI command still fails with the exact line, and Toggle Agent Control fails with no own names', () => {
  assert.equal(
    aiPaletteReading({ queryAi: ['Theia AI: Open Chat'], queryAgent: [], control: CLEAN, ownNames: REAL }),
    'READ ai-palette: FAIL forbidden command "Theia AI: Open Chat"',
  );
  assert.equal(
    aiPaletteReading({ queryAi: [], queryAgent: ['View: Toggle Agent Control'], control: CLEAN, ownNames: [] }),
    'READ ai-palette: FAIL forbidden command "View: Toggle Agent Control"',
  );
});

test('ai-palette: a manifest command title passes with its own names and fails without them', () => {
  const own = ownNamesFromManifest(SAMPLE);
  assert.equal(aiPaletteReading({ queryAi: [], queryAgent: ['Frobnicate agent'], control: CLEAN, ownNames: own }), 'READ ai-palette: ok');
  assert.match(
    aiPaletteReading({ queryAi: [], queryAgent: ['Frobnicate agent'], control: CLEAN, ownNames: [] }),
    /^READ ai-palette: FAIL .*Frobnicate agent/,
  );
});

test('ai-reads.mjs holds no hand-written jawata name', () => {
  const text = readFileSync(join(here, 'ai-reads.mjs'), 'utf8');
  for (const word of ['OWN_VIEWS', 'OWN_NAMES', 'Agent Control', 'Agents and languages']) {
    assert.equal(text.includes(word), false, `ai-reads.mjs still contains ${word}`);
  }
});

test('ai-view: a view menu or side bar with AI Chat or Theia AI fails, one with Jawata Chat passes', () => {
  assert.equal(aiViewReading({ viewMenuEntries: ['Explorer', 'Jawata Chat'], sideBarParts: ['Explorer'], ownNames: REAL }), 'READ ai-view: ok');
  assert.match(aiViewReading({ viewMenuEntries: ['AI Chat'], sideBarParts: [], ownNames: REAL }), /^READ ai-view: FAIL /);
  assert.match(aiViewReading({ viewMenuEntries: [], sideBarParts: ['Theia AI'], ownNames: REAL }), /^READ ai-view: FAIL /);
});

test('ai-view: a name in ownNames passes, the same name with no own names fails', () => {
  assert.equal(aiViewReading({ viewMenuEntries: ['Agent Control'], sideBarParts: [], ownNames: ['Agent Control'] }), 'READ ai-view: ok');
  assert.match(aiViewReading({ viewMenuEntries: ['Agent Control'], sideBarParts: [], ownNames: [] }), /^READ ai-view: FAIL .*Agent Control/);
});

test('ai-settings: a row whose id starts with ai-features fails, empty lists pass', () => {
  assert.equal(aiSettingsReading({ rowsForAgent: [], rowsForAi: [], ownNames: REAL }), 'READ ai-settings: ok');
  assert.match(
    aiSettingsReading({ rowsForAgent: [], rowsForAi: [{ id: 'ai-features.openAiChat.x', label: 'x' }], ownNames: REAL }),
    /^READ ai-settings: FAIL /,
  );
});

test('ai-settings: a row labelled with an own name passes, the same label with no own names fails', () => {
  assert.equal(
    aiSettingsReading({ rowsForAgent: [{ id: 'y', label: 'Agents and languages…' }], rowsForAi: [], ownNames: ['Agents and languages…'] }),
    'READ ai-settings: ok',
  );
  assert.match(
    aiSettingsReading({ rowsForAgent: [{ id: 'y', label: 'Agents and languages…' }], rowsForAi: [], ownNames: [] }),
    /^READ ai-settings: FAIL /,
  );
});

test('ai-menus: a menu entry AI: Add local MCP config... fails and names its menu, a clean menu bar passes', () => {
  assert.equal(aiMenusReading({ menus: [{ menu: 'Tools', entries: ['Run'] }], ownNames: REAL }), 'READ ai-menus: ok');
  const bad = aiMenusReading({ menus: [{ menu: 'Tools', entries: ['AI: Add local MCP config...'] }], ownNames: REAL });
  assert.match(bad, /^READ ai-menus: FAIL /);
  assert.match(bad, /Tools/);
});

test('ai-menus: an own name passes with its names, and fails with none', () => {
  assert.equal(aiMenusReading({ menus: [{ menu: 'View', entries: ['Agent Control'] }], ownNames: ['Agent Control'] }), 'READ ai-menus: ok');
  assert.match(aiMenusReading({ menus: [{ menu: 'View', entries: ['Agent Control'] }], ownNames: [] }), /^READ ai-menus: FAIL /);
});

test('ai-palette: a forbidden result fails, an empty control fails too, a non-empty clean palette passes', () => {
  assert.match(
    aiPaletteReading({ queryAi: ['Show AI Settings'], queryAgent: [], control: CLEAN, ownNames: REAL }),
    /^READ ai-palette: FAIL /,
  );
  assert.match(aiPaletteReading({ queryAi: [], queryAgent: [], control: [], ownNames: REAL }), /^READ ai-palette: FAIL /);
  assert.equal(
    aiPaletteReading({ queryAi: ['Jawata: Run Seat'], queryAgent: ['Jawata: Show Seats'], control: CLEAN, ownNames: REAL }),
    'READ ai-palette: ok',
  );
});

test('ai-view: jawata own names pass (Agents and languages, Agent Control), AI Chat still fails naming it', () => {
  assert.equal(
    aiViewReading({ viewMenuEntries: ['Agents and languages'], sideBarParts: ['Chat', 'Agent Control'], ownNames: REAL }),
    'READ ai-view: ok',
  );
  assert.match(aiViewReading({ viewMenuEntries: ['AI Chat'], sideBarParts: [], ownNames: REAL }), /^READ ai-view: FAIL .*AI Chat/);
});

test('ai-palette: jawata own focus commands pass, AI: Add local MCP config... fails, other agent names fail naming them', () => {
  assert.equal(
    aiPaletteReading({
      queryAi: [],
      queryAgent: ['Agent Control: Focus on Agent Control View', 'Focus on Agents and languages View'],
      control: CLEAN,
      ownNames: REAL,
    }),
    'READ ai-palette: ok',
  );
  assert.match(
    aiPaletteReading({ queryAi: ['AI: Add local MCP config...'], queryAgent: [], control: CLEAN, ownNames: REAL }),
    /^READ ai-palette: FAIL /,
  );
  assert.match(
    aiPaletteReading({ queryAi: [], queryAgent: ['Agent Configuration: Focus on Agent Configuration View'], control: CLEAN, ownNames: REAL }),
    /^READ ai-palette: FAIL .*Agent Configuration/,
  );
  assert.match(
    aiPaletteReading({ queryAi: [], queryAgent: ['Agent Control View'], control: CLEAN, ownNames: REAL }),
    /^READ ai-palette: FAIL .*Agent Control View/,
  );
});

test('ai-menus: an entry Agents and languages… passes, an entry Agents fails naming its menu', () => {
  assert.equal(aiMenusReading({ menus: [{ menu: 'View', entries: ['Agents and languages…'] }], ownNames: REAL }), 'READ ai-menus: ok');
  const bad = aiMenusReading({ menus: [{ menu: 'View', entries: ['Agents'] }], ownNames: REAL });
  assert.match(bad, /^READ ai-menus: FAIL /);
  assert.match(bad, /View/);
});

test('ai-chat-jawata: tabs without a jawata chat title fail with the tabs named', () => {
  const bad = chatReading({ tabTitles: ['Explorer'], frameText: 'Seats' });
  assert.match(bad, /^READ ai-chat-jawata: FAIL no jawata chat tab/);
  assert.match(bad, /"Explorer"/);
});

test('ai-chat-jawata: a jawata chat tab with blank frame text fails with the empty-text line', () => {
  assert.equal(
    chatReading({ tabTitles: ['Explorer', 'jawata chat'], frameText: '   ' }),
    'READ ai-chat-jawata: FAIL the jawata chat frame text is empty',
  );
});

test('ai-chat-jawata: a jawata chat tab with frame text Seats Skills Utilities /seat-x reads ok', () => {
  assert.equal(chatReading({ tabTitles: ['Explorer', 'jawata chat'], frameText: 'Seats Skills Utilities /seat-x' }), 'READ ai-chat-jawata: ok');
});

test('ai-chat-jawata: a jawata chat tab whose frame text names neither seats nor skills fails naming them', () => {
  const bad = chatReading({ tabTitles: ['Explorer', 'jawata chat'], frameText: '0 agents working No agents are working.' });
  assert.match(bad, /^READ ai-chat-jawata: FAIL the jawata chat frame text names neither seats nor skills, it reads 0 agents working/);
});

test('chat-seats-skills: an opened list holding the Seats and Skills headings reads ok', () => {
  assert.equal(chatSeatsSkillsReading({ listText: 'Seats /a /b Skills /c' }), 'READ chat-seats-skills: ok');
});

test('chat-seats-skills: an opened list with only the Seats heading fails naming the heading found', () => {
  const bad = chatSeatsSkillsReading({ listText: 'Seats /a /b' });
  assert.match(bad, /^READ chat-seats-skills: FAIL /);
  assert.match(bad, /Seats/);
});

test('chat-seats-skills: an opened list with only the Skills heading fails naming the heading found', () => {
  const bad = chatSeatsSkillsReading({ listText: 'Skills /c' });
  assert.match(bad, /^READ chat-seats-skills: FAIL /);
  assert.match(bad, /Skills/);
});

test('chat-seats-skills: the sentence that the agent sent no commands fails naming that sentence', () => {
  const sentence = 'The agent sent no commands for this session, so there is nothing to pick here.';
  const bad = chatSeatsSkillsReading({ listText: sentence });
  assert.match(bad, /^READ chat-seats-skills: FAIL /);
  assert.ok(bad.includes(sentence), bad);
});

test('chat-seats-skills: an empty opened list fails', () => {
  assert.match(chatSeatsSkillsReading({ listText: '' }), /^READ chat-seats-skills: FAIL /);
});

// The text the failing window run read: about 20 lines of tab and newline first, then the list, with its headings upper case as the page shows them.
const RUN_LIST = [
  '0 agents working',
  'principal (/main)',
  'waiting for you',
  'stand-in',
  'History',
  'Disconnect',
  'SEATS',
  '/stand-in-seat-a',
  'The stand-in seat stand-in-seat-a.',
  '/stand-in-seat-b',
  'The stand-in seat stand-in-seat-b.',
  'SKILLS',
  '/stand-in-skill-a',
  'The stand-in skill stand-in-skill-a.',
].join('\n');
const WHITESPACE_LEAD = '\t\n'.repeat(20);

test('chat-seats-skills: the list of the failing run, upper-case headings after a whitespace lead, reads ok', () => {
  assert.equal(chatSeatsSkillsReading({ listText: `${WHITESPACE_LEAD}${RUN_LIST}` }), 'READ chat-seats-skills: ok');
});

test('chat-seats-skills: the same list cut before its SKILLS line fails naming Seats as the heading found', () => {
  const cut = RUN_LIST.slice(0, RUN_LIST.indexOf('SKILLS'));
  const bad = chatSeatsSkillsReading({ listText: `${WHITESPACE_LEAD}${cut}` });
  assert.match(bad, /^READ chat-seats-skills: FAIL the opened list holds Seats,/);
});

test('chat-seats-skills: a list of agent lines with no heading fails saying it holds none', () => {
  const bad = chatSeatsSkillsReading({ listText: '0 agents working\nprincipal (/main)\nwaiting for you' });
  assert.match(bad, /^READ chat-seats-skills: FAIL the opened list holds none,/);
});

test('chat-seats-skills: seat and skill inside names, with no heading, fails', () => {
  const bad = chatSeatsSkillsReading({ listText: '/stand-in-seat-a The stand-in seat stand-in-seat-a. /stand-in-skill-a' });
  assert.match(bad, /^READ chat-seats-skills: FAIL /);
});

test('chat-seats-skills: a whitespace-led list fails showing its words, not its leading whitespace', () => {
  const bad = chatSeatsSkillsReading({ listText: `\n\t\n\n0 agents working` });
  assert.ok(bad.includes('it reads 0 agents working'), bad);
});

test('ai-check: the driver names chatSeatsSkillsReading and the list button title', () => {
  const source = readFileSync(join(here, 'ai-check.mjs'), 'utf8');
  assert.ok(source.includes('chatSeatsSkillsReading'), 'ai-check.mjs does not name chatSeatsSkillsReading');
  assert.ok(source.includes('Lists the seats and skills you can start'), 'ai-check.mjs does not name the list button title');
});

test('ai-palette: the plain focus form of an explorer view of the manifest passes; plain forms Theia cannot make fail naming them', () => {
  assert.equal(
    aiPaletteReading({ queryAi: [], queryAgent: ['Focus on Agents and languages View'], control: CLEAN, ownNames: REAL }),
    'READ ai-palette: ok',
  );
  // A view of a plugin container is labelled with its container, so its plain form is not a name Theia makes.
  assert.match(
    aiPaletteReading({ queryAi: [], queryAgent: ['Focus on Agent Control View'], control: CLEAN, ownNames: REAL }),
    /^READ ai-palette: FAIL .*Focus on Agent Control View/,
  );
  assert.match(
    aiPaletteReading({ queryAi: [], queryAgent: ['Focus on Agent Configuration View'], control: CLEAN, ownNames: REAL }),
    /^READ ai-palette: FAIL .*Focus on Agent Configuration View/,
  );
  assert.match(
    aiPaletteReading({ queryAi: [], queryAgent: ['Focus on Agents View'], control: CLEAN, ownNames: REAL }),
    /^READ ai-palette: FAIL .*Focus on Agents View/,
  );
  assert.match(
    aiPaletteReading({ queryAi: [], queryAgent: ['Focus on Agents and languages View extra'], control: CLEAN, ownNames: REAL }),
    /^READ ai-palette: FAIL .*Focus on Agents and languages View extra/,
  );
});

test('ai-palette: the container focus form of Agent Control passes, an explorer view with a container prefix fails', () => {
  assert.equal(
    aiPaletteReading({ queryAi: [], queryAgent: ['Agent Control: Focus on Agent Control View'], control: CLEAN, ownNames: REAL }),
    'READ ai-palette: ok',
  );
  // Theia prefixes only the views of plugin containers; Agents and languages sits in the built-in explorer, so this name is not made.
  assert.match(
    aiPaletteReading({ queryAi: [], queryAgent: ['Explorer: Focus on Agents and languages View'], control: CLEAN, ownNames: REAL }),
    /^READ ai-palette: FAIL .*Explorer: Focus on Agents and languages View/,
  );
});
