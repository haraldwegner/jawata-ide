import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(here, '..');
const repoRoot = path.resolve(pkgRoot, '..', '..');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const dataFile = path.join(pkgRoot, 'src', 'browser', 'jawata-ultra-data.js');

test('(a) registerJawataUltra calls registerParsedTheme once with the jawata-ultra registration and returns its answer', async () => {
  const { registerJawataUltra } = await import('../src/browser/jawata-ultra-registration.js');
  const data = await import('../src/browser/jawata-ultra-data.js');
  const calls = [];
  const answer = { registered: true };
  const service = { registerParsedTheme: (arg) => { calls.push(arg); return answer; } };
  const result = registerJawataUltra(service, data);
  assert.equal(calls.length, 1);
  const [arg] = calls;
  assert.equal(arg.id, 'jawata-ultra');
  assert.equal(arg.label, 'jawata-ultra');
  assert.equal(arg.uiTheme, 'vs-dark');
  assert.equal(arg.json.name, 'jawata-ultra');
  assert.equal(arg.json.include, './dark_modern.json');
  assert.deepEqual(Object.keys(arg.includes).sort(), ['./dark_modern.json', './dark_plus.json', './dark_vs.json']);
  assert.equal(result, answer);
});

test('(i) registerJawataUltra with the real data passes terminal.background #1E1F22, the editor background of dark_modern', async () => {
  const { registerJawataUltra } = await import('../src/browser/jawata-ultra-registration.js');
  const data = await import('../src/browser/jawata-ultra-data.js');
  const calls = [];
  registerJawataUltra({ registerParsedTheme: (arg) => { calls.push(arg); } }, data);
  assert.equal(calls[0].json.colors['terminal.background'], '#1E1F22');
});

test('(j) the terminal.background passed equals the editor.background of the dark_modern include passed in the same call', async () => {
  const { registerJawataUltra } = await import('../src/browser/jawata-ultra-registration.js');
  const data = await import('../src/browser/jawata-ultra-data.js');
  const calls = [];
  registerJawataUltra({ registerParsedTheme: (arg) => { calls.push(arg); } }, data);
  const [arg] = calls;
  assert.equal(arg.json.colors['terminal.background'], arg.includes['./dark_modern.json'].colors['editor.background']);
});

test('(k) with no colors in the main theme, terminal.background takes the editor.background of dark_modern', async () => {
  const { registerJawataUltra } = await import('../src/browser/jawata-ultra-registration.js');
  const data = { main: '{"name":"x"}', dark_modern: '{"colors":{"editor.background":"#123456"}}', dark_plus: '{}', dark_vs: '{}' };
  const calls = [];
  registerJawataUltra({ registerParsedTheme: (arg) => { calls.push(arg); } }, data);
  assert.equal(calls[0].json.colors['terminal.background'], '#123456');
});

test('(l) a terminal.background the main theme already holds is kept', async () => {
  const { registerJawataUltra } = await import('../src/browser/jawata-ultra-registration.js');
  const data = { main: '{"name":"x","colors":{"terminal.background":"#abcdef"}}', dark_modern: '{"colors":{"editor.background":"#123456"}}', dark_plus: '{}', dark_vs: '{}' };
  const calls = [];
  registerJawataUltra({ registerParsedTheme: (arg) => { calls.push(arg); } }, data);
  assert.equal(calls[0].json.colors['terminal.background'], '#abcdef');
});

test('(b) jawata-ultra-data holds the four theme texts, each parsing with comments allowed; dark_vs names Dark (Visual Studio); main is renamed and has no JetBrains New Dark', async () => {
  const { parse } = await import('jsonc-parser');
  const data = await import('../src/browser/jawata-ultra-data.js');
  for (const key of ['main', 'dark_modern', 'dark_plus', 'dark_vs']) {
    assert.equal(typeof data[key], 'string', `${key} is a string`);
    const parsed = parse(data[key], undefined, { disallowComments: false });
    assert.ok(parsed && (parsed.colors !== undefined || parsed.tokenColors !== undefined), `${key} has colors or tokenColors`);
  }
  assert.ok(data.dark_vs.includes('Dark (Visual Studio)'));
  assert.ok(data.main.includes('"name": "jawata-ultra"'));
  assert.equal(data.main.includes('JetBrains New Dark'), false);
});

test('(c) the root package.json makes jawata-ultra the default theme and depends on jawata-ide-theme 0.0.1', () => {
  const root = readJson(path.join(repoRoot, 'package.json'));
  assert.equal(root.theia.frontend.config.defaultTheme, 'jawata-ultra');
  assert.equal(root.dependencies['jawata-ide-theme'], '0.0.1');
});

test('(d) the extension package.json is a Theia extension: name, version, no contributes, no engines, and its frontend module exists', () => {
  const pkg = readJson(path.join(pkgRoot, 'package.json'));
  assert.equal(pkg.name, 'jawata-ide-theme');
  assert.equal(pkg.version, '0.0.1');
  assert.equal('contributes' in pkg, false);
  assert.equal('engines' in pkg, false);
  const frontend = pkg.theiaExtensions[0].frontend;
  assert.ok(fs.existsSync(path.join(pkgRoot, `${frontend}.js`)), `${frontend}.js exists in the package`);
});

test('(e) the licence file beside the extension is the MIT text of Arby', () => {
  const text = fs.readFileSync(path.join(pkgRoot, 'LICENSE-Arby.txt'), 'utf8');
  assert.ok(text.includes('MIT License'));
  assert.ok(text.includes('Copyright (c) 2023 Arby'));
});

test('(f) no plugin under plugins/ contributes a theme or is named like the theme', () => {
  const plugins = path.join(repoRoot, 'plugins');
  if (!fs.existsSync(plugins)) return;
  for (const entry of fs.readdirSync(plugins, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    assert.ok(!/jetbrains-new-dark|jawata-ultra/i.test(entry.name), `plugin folder ${entry.name} is named like the theme`);
    const manifest = path.join(plugins, entry.name, 'package.json');
    if (!fs.existsSync(manifest)) continue;
    const pkg = readJson(manifest);
    assert.equal(pkg.contributes?.themes, undefined, `${entry.name} contributes themes`);
  }
});

test('(g) notices/jawata-ide/NOTICE.md names the author, the theme, the version, the MIT grant and the Microsoft notice', () => {
  const text = fs.readFileSync(path.join(repoRoot, 'notices', 'jawata-ide', 'NOTICE.md'), 'utf8');
  for (const needle of ['Arby', 'jawata-ultra', '0.0.1', 'Permission is hereby granted, free of charge', 'Microsoft Corporation']) {
    assert.ok(text.includes(needle), `NOTICE.md contains ${needle}`);
  }
});

test('(h) theme-data exits 1 for a missing folder and leaves jawata-ultra-data.js as it was', () => {
  const before = fs.existsSync(dataFile) ? fs.readFileSync(dataFile) : null;
  const run = spawnSync(process.execPath, ['scripts/theme-data.mjs', '/nonexistent-folder-of-the-test'], { cwd: repoRoot, encoding: 'utf8' });
  assert.equal(run.status, 1, `stderr: ${run.stderr}`);
  const after = fs.existsSync(dataFile) ? fs.readFileSync(dataFile) : null;
  assert.equal(after === null, before === null);
  if (before !== null) assert.ok(before.equals(after), 'the data file is unchanged');
});
