/**
 * Tests of the startup module of the java commands check: the copy of the plugins folder and the check of its source
 * paths, on scratch fixtures under /tmp and on the real folder when it exists.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync, readFileSync, readdirSync, statSync,
} from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXTENSION_PARTS, startupPathsMissing, copyPlugins } from './java-commands-startup.mjs';

const BASE = mkdtempSync('/tmp/28l-startup-test-');
const SCRIPTS = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(SCRIPTS, '..');
const REAL_CHAT = '/tmp/28l-chat-merge';

after(() => {
  rmSync(BASE, { recursive: true, force: true });
});

/**
 * Writes a text file, making its folders.
 *
 * @param {string} path the file to write
 * @param {string} text the text of the file
 */
function put(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

/**
 * Builds a fresh fixture under the test base: a fake repository root with the old plugins, and a fake chat source
 * whose packages/vscode-java holds the real file names (README.md, no readme.md).
 *
 * @param {string} name the fixture folder name
 * @returns {{ root: string, chat: string, pluginsCopy: string, source: string }} the fixture paths
 */
function fixture(name) {
  const dir = join(BASE, name);
  const root = join(dir, 'root');
  const chat = join(dir, 'chat');
  const source = join(chat, 'packages', 'vscode-java');
  const pluginsCopy = join(dir, 'plugins-copy');
  put(join(root, 'plugins', 'jawata-chat', 'extension', 'package.json'), 'CHAT');
  const oldExt = join(root, 'plugins', 'jawata-java', 'extension');
  put(join(oldExt, 'package.json'), 'OLD-MANIFEST');
  put(join(oldExt, 'readme.md'), 'OLD-README');
  put(join(oldExt, 'LICENSE.txt'), 'OLD-LICENSE');
  put(join(oldExt, 'resources', 'icon.png'), 'OLD-ICON');
  put(join(oldExt, 'dist', 'extension.js'), 'OLD-DIST');
  put(join(source, 'package.json'), 'NEW-MANIFEST');
  put(join(source, 'README.md'), 'NEW-README');
  put(join(source, 'LICENSE'), 'LICENSE');
  put(join(source, '.gitignore'), 'node_modules');
  put(join(source, 'eslint.config.mjs'), 'export default [];');
  put(join(source, 'webpack.config.js'), 'module.exports = {};');
  put(join(source, 'src', 'features.ts'), 'export {};');
  put(join(source, 'snippets', 'java.json'), '{}');
  put(join(source, 'dist', 'extension.js'), 'NEW-DIST');
  put(join(source, 'dist', 'profile.js'), 'PROFILE');
  put(join(source, 'media', 'walkthrough', 'open-folder.md'), 'WALK');
  put(join(source, 'resources', 'icon.png'), 'NEW-ICON');
  return { root, chat, pluginsCopy, source };
}

/**
 * Lists every file under a folder, as paths relative to it.
 *
 * @param {string} folder the folder to walk
 * @returns {string[]} the relative file paths
 */
function filesUnder(folder) {
  const out = [];
  const walk = (dir, rel) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const here = rel ? `${rel}/${entry}` : entry;
      if (statSync(full).isDirectory()) {
        walk(full, here);
      } else {
        out.push(here);
      }
    }
  };
  walk(folder, '');
  return out;
}

test('copyPlugins on the fixture does not throw and copies the new extension parts', () => {
  const f = fixture('copy-parts');
  copyPlugins({ root: f.root, chatSource: f.chat, pluginsCopy: f.pluginsCopy });
  const ext = join(f.pluginsCopy, 'jawata-java', 'extension');
  assert.equal(readFileSync(join(ext, 'package.json'), 'utf8'), 'NEW-MANIFEST');
  assert.equal(readFileSync(join(ext, 'readme.md'), 'utf8'), 'NEW-README');
  assert.equal(readFileSync(join(ext, 'snippets', 'java.json'), 'utf8'), '{}');
  assert.equal(readFileSync(join(ext, 'dist', 'extension.js'), 'utf8'), 'NEW-DIST');
  assert.equal(readFileSync(join(ext, 'media', 'walkthrough', 'open-folder.md'), 'utf8'), 'WALK');
  assert.equal(readFileSync(join(ext, 'resources', 'icon.png'), 'utf8'), 'NEW-ICON');
});

test('the copy replaces the extension folder: no LICENSE.txt and no OLD text, no src or .gitignore', () => {
  const f = fixture('copy-replaces');
  copyPlugins({ root: f.root, chatSource: f.chat, pluginsCopy: f.pluginsCopy });
  const ext = join(f.pluginsCopy, 'jawata-java', 'extension');
  assert.equal(existsSync(join(ext, 'LICENSE.txt')), false);
  assert.equal(existsSync(join(ext, 'src')), false);
  assert.equal(existsSync(join(ext, '.gitignore')), false);
  for (const rel of filesUnder(ext)) {
    assert.equal(readFileSync(join(ext, rel), 'utf8').includes('OLD-'), false, `OLD text in ${rel}`);
  }
});

test('the copy still holds the chat plugin, copied whole', () => {
  const f = fixture('copy-chat');
  copyPlugins({ root: f.root, chatSource: f.chat, pluginsCopy: f.pluginsCopy });
  assert.equal(
    readFileSync(join(f.pluginsCopy, 'jawata-chat', 'extension', 'package.json'), 'utf8'),
    'CHAT',
  );
});

test("the fake root's own plugins folder is unchanged after the copy", () => {
  const f = fixture('root-unchanged');
  copyPlugins({ root: f.root, chatSource: f.chat, pluginsCopy: f.pluginsCopy });
  assert.equal(
    readFileSync(join(f.root, 'plugins', 'jawata-java', 'extension', 'readme.md'), 'utf8'),
    'OLD-README',
  );
});

test('EXTENSION_PARTS is exactly the six pairs of the package and its resources', () => {
  assert.deepEqual(EXTENSION_PARTS, [
    ['package.json', 'package.json'],
    ['README.md', 'readme.md'],
    ['snippets', 'snippets'],
    ['dist', 'dist'],
    ['media', 'media'],
    ['resources', 'resources'],
  ]);
});

test('startupPathsMissing on the fixture returns an empty array', () => {
  const f = fixture('paths-complete');
  assert.deepEqual(startupPathsMissing({ root: f.root, chatSource: f.chat }), []);
});

test('with README.md deleted startupPathsMissing returns exactly that one path', () => {
  const f = fixture('paths-no-readme');
  rmSync(join(f.source, 'README.md'));
  assert.deepEqual(
    startupPathsMissing({ root: f.root, chatSource: f.chat }),
    [join(f.chat, 'packages', 'vscode-java', 'README.md')],
  );
});

test('a lowercase readme.md in place of README.md still reports README.md missing', () => {
  const f = fixture('paths-lowercase');
  rmSync(join(f.source, 'README.md'));
  put(join(f.source, 'readme.md'), 'lower');
  assert.deepEqual(
    startupPathsMissing({ root: f.root, chatSource: f.chat }),
    [join(f.chat, 'packages', 'vscode-java', 'README.md')],
  );
});

test("with the fake root's plugins folder removed it returns the plugins path and the extension path, in order", () => {
  const f = fixture('paths-no-plugins');
  rmSync(join(f.root, 'plugins'), { recursive: true, force: true });
  assert.deepEqual(startupPathsMissing({ root: f.root, chatSource: f.chat }), [
    join(f.root, 'plugins'),
    join(f.root, 'plugins', 'jawata-java', 'extension'),
  ]);
});

test('the real folder has every startup path (read-only; skipped when absent)', () => {
  if (!existsSync(join(REAL_CHAT, 'packages', 'vscode-java'))) {
    console.log('skipped: no real folder');
    return;
  }
  assert.deepEqual(startupPathsMissing({ root: REPO, chatSource: REAL_CHAT }), []);
});
