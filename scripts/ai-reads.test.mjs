// Tests the pure readers of the AI window check (scripts/ai-reads.mjs) on samples: each reader has an ok sample and a FAIL sample.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiViewReading, aiSettingsReading, aiMenusReading, aiPaletteReading, chatReading } from './ai-reads.mjs';

test('ai-view: a view menu or side bar with AI Chat or Theia AI fails, one with Jawata Chat passes', () => {
  assert.equal(aiViewReading({ viewMenuEntries: ['Explorer', 'Jawata Chat'], sideBarParts: ['Explorer'] }), 'READ ai-view: ok');
  assert.match(aiViewReading({ viewMenuEntries: ['AI Chat'], sideBarParts: [] }), /^READ ai-view: FAIL /);
  assert.match(aiViewReading({ viewMenuEntries: [], sideBarParts: ['Theia AI'] }), /^READ ai-view: FAIL /);
});

test('ai-settings: a row whose id starts with ai-features fails, empty lists pass', () => {
  assert.equal(aiSettingsReading({ rowsForAgent: [], rowsForAi: [] }), 'READ ai-settings: ok');
  assert.match(
    aiSettingsReading({ rowsForAgent: [], rowsForAi: [{ id: 'ai-features.openAiChat.x', label: 'x' }] }),
    /^READ ai-settings: FAIL /,
  );
});

test('ai-menus: a menu entry AI: Add local MCP config... fails and names its menu, a clean menu bar passes', () => {
  assert.equal(aiMenusReading({ menus: [{ menu: 'Tools', entries: ['Run'] }] }), 'READ ai-menus: ok');
  const bad = aiMenusReading({ menus: [{ menu: 'Tools', entries: ['AI: Add local MCP config...'] }] });
  assert.match(bad, /^READ ai-menus: FAIL /);
  assert.match(bad, /Tools/);
});

test('ai-palette: a forbidden result fails, an empty control fails too, a non-empty clean palette passes', () => {
  assert.match(
    aiPaletteReading({ queryAi: ['Show AI Settings'], queryAgent: [], control: ['Preferences: Open Settings (UI)'] }),
    /^READ ai-palette: FAIL /,
  );
  assert.match(aiPaletteReading({ queryAi: [], queryAgent: [], control: [] }), /^READ ai-palette: FAIL /);
  assert.equal(
    aiPaletteReading({
      queryAi: ['Jawata: Run Seat'],
      queryAgent: ['Jawata: Show Seats'],
      control: ['Preferences: Open Settings (UI)'],
    }),
    'READ ai-palette: ok',
  );
});

test('ai-view: jawata own names pass (Agents and languages, Agent Control), AI Chat still fails naming it', () => {
  assert.equal(
    aiViewReading({ viewMenuEntries: ['Agents and languages'], sideBarParts: ['Chat', 'Agent Control'] }),
    'READ ai-view: ok',
  );
  assert.match(aiViewReading({ viewMenuEntries: ['AI Chat'], sideBarParts: [] }), /^READ ai-view: FAIL .*AI Chat/);
});

test('ai-palette: jawata own focus commands pass, AI: Add local MCP config... fails, other agent names fail naming them', () => {
  assert.equal(
    aiPaletteReading({
      queryAi: [],
      queryAgent: ['Agent Control: Focus on Agent Control View', 'Explorer: Focus on Agents and languages View'],
      control: ['Preferences: Open Settings (UI)'],
    }),
    'READ ai-palette: ok',
  );
  assert.match(
    aiPaletteReading({ queryAi: ['AI: Add local MCP config...'], queryAgent: [], control: ['Preferences: Open Settings (UI)'] }),
    /^READ ai-palette: FAIL /,
  );
  assert.match(
    aiPaletteReading({ queryAi: [], queryAgent: ['Agent Configuration: Focus on Agent Configuration View'], control: ['Preferences: Open Settings (UI)'] }),
    /^READ ai-palette: FAIL .*Agent Configuration/,
  );
  assert.match(
    aiPaletteReading({ queryAi: [], queryAgent: ['Agent Control View'], control: ['Preferences: Open Settings (UI)'] }),
    /^READ ai-palette: FAIL .*Agent Control View/,
  );
});

test('ai-menus: an entry Agents and languages… passes, an entry Agents fails naming its menu', () => {
  assert.equal(aiMenusReading({ menus: [{ menu: 'View', entries: ['Agents and languages…'] }] }), 'READ ai-menus: ok');
  const bad = aiMenusReading({ menus: [{ menu: 'View', entries: ['Agents'] }] });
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

test('ai-chat-jawata: a jawata chat tab with frame text Connect an agent reads ok', () => {
  assert.equal(chatReading({ tabTitles: ['Explorer', 'jawata chat'], frameText: 'Connect an agent' }), 'READ ai-chat-jawata: ok');
});

test('ai-palette: the plain focus form of jawata own views passes, other plain focus forms fail naming them', () => {
  const clean = ['Preferences: Open Settings (UI)'];
  assert.equal(
    aiPaletteReading({ queryAi: [], queryAgent: ['Focus on Agents and languages View', 'Focus on Agent Control View'], control: clean }),
    'READ ai-palette: ok',
  );
  assert.match(
    aiPaletteReading({ queryAi: [], queryAgent: ['Focus on Agent Configuration View'], control: clean }),
    /^READ ai-palette: FAIL .*Focus on Agent Configuration View/,
  );
  assert.match(
    aiPaletteReading({ queryAi: [], queryAgent: ['Focus on Agents View'], control: clean }),
    /^READ ai-palette: FAIL .*Focus on Agents View/,
  );
  assert.match(
    aiPaletteReading({ queryAi: [], queryAgent: ['Focus on Agents and languages View extra'], control: clean }),
    /^READ ai-palette: FAIL .*Focus on Agents and languages View extra/,
  );
});

test('ai-palette: the container focus form of Agent Control still passes', () => {
  assert.equal(
    aiPaletteReading({ queryAi: [], queryAgent: ['Agent Control: Focus on Agent Control View'], control: ['Preferences: Open Settings (UI)'] }),
    'READ ai-palette: ok',
  );
});
