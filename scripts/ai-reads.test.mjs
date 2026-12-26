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

test('ai-chat-jawata: no jawata chat part fails, an empty frame text fails, a frame text holding Seats passes', () => {
  assert.match(chatReading({ parts: ['Explorer'], frameText: 'Seats' }), /^READ ai-chat-jawata: FAIL /);
  assert.match(chatReading({ parts: ['Jawata Chat'], frameText: '' }), /^READ ai-chat-jawata: FAIL /);
  assert.equal(chatReading({ parts: ['Jawata Chat'], frameText: 'Seats' }), 'READ ai-chat-jawata: ok');
});
