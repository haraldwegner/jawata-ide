// Tests the decision code of jawata-ide-java, the pinned lists it imports, and the text of the package's own files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isBlocked, languageDefinitions, pluginIdOf, routerConfigFor } from '../src/common/java-decision.js';
import { LANGUAGE_IDS, RIVAL_EXTENSIONS } from '../src/common/pinned-lists.js';
import * as decision from '../src/common/java-decision.js';

const PKG = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(PKG, '..', '..');
const text = (file) => readFileSync(join(PKG, file), 'utf8');

// Every file under a folder, as paths relative to the package.
function filesUnder(folder) {
  const out = [];
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) out.push(...filesUnder(path));
    else out.push(relative(PKG, path));
  }
  return out;
}

// The colour tokenizer: javaTokenize runs the rules of javaMonarchRules on one line (the test's own interpreter, see java-decision.js).
const significant = (tokens) => tokens.filter((t) => t.token !== 'white');

// Proves: the keywords and the capitalised class name of a declaration are tokens of their own kinds, and the brace is a delimiter.
test('C5c colour: javaTokenize of public class Hello { gives keyword, keyword, type identifier and delimiter tokens', () => {
  const { tokens } = decision.javaTokenize(decision.javaMonarchRules(), 'public class Hello {');
  assert.deepEqual(significant(tokens), [
    { text: 'public', token: 'keyword.java' },
    { text: 'class', token: 'keyword.java' },
    { text: 'Hello', token: 'type.identifier.java' },
    { text: '{', token: 'delimiter.java' },
  ]);
});

// Proves: a capitalised type name and a lower-case name are different token names, so the editor can colour them differently.
test('C5c colour: javaTokenize of String[] args gives String a type identifier and args an identifier', () => {
  const { tokens } = decision.javaTokenize(decision.javaMonarchRules(), 'String[] args');
  assert.ok(tokens.some((t) => t.text === 'String' && t.token === 'type.identifier.java'), JSON.stringify(tokens));
  assert.ok(tokens.some((t) => t.text === 'args' && t.token === 'identifier.java'), JSON.stringify(tokens));
});

// Proves: a string literal is one string token that keeps its quote content.
test('C5c colour: javaTokenize of a call with a string literal gives the literal as one string token', () => {
  const { tokens } = decision.javaTokenize(decision.javaMonarchRules(), 'System.out.println("hello");');
  assert.ok(tokens.some((t) => t.text === '"hello"' && t.token === 'string.java'), JSON.stringify(tokens));
});

// Proves: a hexadecimal number is one number token, and a line comment is one comment token.
test('C5c colour: javaTokenize of int n = 0x1F; // note gives 0x1F a number token and the comment one comment token', () => {
  const { tokens } = decision.javaTokenize(decision.javaMonarchRules(), 'int n = 0x1F; // note');
  assert.ok(tokens.some((t) => t.text === '0x1F' && t.token === 'number.java'), JSON.stringify(tokens));
  assert.ok(tokens.some((t) => t.text === '// note' && t.token === 'comment.java'), JSON.stringify(tokens));
});

// Proves: a block comment that starts on one line carries its state to the next line, where it ends and the code after it is tokenized.
test('C5c colour: a block comment carries its state across two lines and the code after its end is tokenized', () => {
  const rules = decision.javaMonarchRules();
  const first = decision.javaTokenize(rules, '/* start');
  assert.equal(first.state, 'comment');
  assert.ok(significant(first.tokens).every((t) => t.token === 'comment.java'), JSON.stringify(first.tokens));
  const second = decision.javaTokenize(rules, 'end */ int x;', first.state);
  assert.equal(second.state, 'root');
  assert.ok(significant(second.tokens).filter((t) => t.text.includes('end')).every((t) => t.token === 'comment.java'), JSON.stringify(second.tokens));
  assert.ok(second.tokens.some((t) => t.text === 'int' && t.token === 'keyword.java'), JSON.stringify(second.tokens));
});

// Proves: the rules object is plain data: it serialises to JSON with no function in it, and its keyword list survives the round trip.
test('C5c colour: the rules object serialises to JSON without functions and keeps its keyword list', () => {
  const rules = decision.javaMonarchRules();
  const json = JSON.stringify(rules);
  assert.equal(json.includes('function'), false);
  assert.deepEqual(JSON.parse(json).keywords, rules.keywords);
});

// Proves: the language definition of java is unchanged by the tokenizer.
test('C5c colour: languageDefinitions of java is the same definition as before', () => {
  assert.deepEqual(decision.languageDefinitions(['java']), [{ id: 'java', extensions: ['.java'], aliases: ['Java', 'java'] }]);
});

// Proves: the frontend module sets the tokenizer for java and still registers the language with Monaco.
test('C5c colour: the frontend module names setMonarchTokensProvider and javaMonarchRules and still names monaco.languages.register', () => {
  const source = text('src/browser/java-frontend-module.js');
  for (const name of ['setMonarchTokensProvider', 'javaMonarchRules', 'monaco.languages.register']) {
    assert.ok(source.includes(name), `the frontend module names ${name}`);
  }
});

test('isBlocked is true for redhat.java in any case and false for jawata.jawata-java', () => {
  assert.equal(isBlocked('redhat.java', ['redhat.java']), true);
  assert.equal(isBlocked('RedHat.Java', ['redhat.java']), true);
  assert.equal(isBlocked('jawata.jawata-java', ['redhat.java']), false);
});

test('the block fails when its entry is removed from the list', () => {
  assert.equal(isBlocked('redhat.java', []), false);
  assert.equal(isBlocked('redhat.java', ['other.thing']), false);
});

test('pluginIdOf lower-cases publisher and name', () => {
  assert.equal(pluginIdOf({ publisher: 'RedHat', name: 'Java' }), 'redhat.java');
});

test('routerConfigFor without a config gives the open-vsx registry, use and one rule for redhat.java', () => {
  const config = routerConfigFor(['redhat.java'], { config: undefined, registryApiUri: 'https://x/api' });
  assert.deepEqual(config.registries, { 'open-vsx': 'https://x/api' });
  assert.deepEqual(config.use, ['open-vsx']);
  assert.deepEqual(config.rules, [{ ifExtensionIdMatches: '^redhat\\.java$', use: null }]);
});

test('routerConfigFor with a given config keeps its rules after ours', () => {
  const given = { registries: { a: 'u' }, use: 'a', rules: [{ ifExtensionIdMatches: '^x$', use: null }] };
  const config = routerConfigFor(['redhat.java'], { config: given, registryApiUri: 'https://x/api' });
  assert.deepEqual(config.rules, [
    { ifExtensionIdMatches: '^redhat\\.java$', use: null },
    { ifExtensionIdMatches: '^x$', use: null },
  ]);
});

test('languageDefinitions gives java with .java, and skips an id it does not know', () => {
  assert.deepEqual(languageDefinitions(['java']), [{ id: 'java', extensions: ['.java'], aliases: ['Java', 'java'] }]);
  assert.deepEqual(languageDefinitions(['nothing-known']), []);
});

test('the pinned lists hold redhat.java as a rival and java as a language, which has a definition', () => {
  assert.ok(RIVAL_EXTENSIONS.includes('redhat.java'), JSON.stringify(RIVAL_EXTENSIONS));
  assert.ok(LANGUAGE_IDS.includes('java'), JSON.stringify(LANGUAGE_IDS));
  assert.equal(languageDefinitions(LANGUAGE_IDS).some((definition) => definition.id === 'java'), true);
});

test('the backend module overrides the deployer and the router config with the decision code', () => {
  const backend = text('src/node/java-backend-module.js');
  for (const name of ['PluginDeployer', 'PluginDeployerImpl', 'resolvePlugins', 'VSXEnvironment', 'getOvsxRouterConfig', 'isBlocked', 'RIVAL_EXTENSIONS']) {
    assert.ok(backend.includes(name), `the backend module names ${name}`);
  }
});

test('the frontend module registers the languages with monaco', () => {
  const frontend = text('src/browser/java-frontend-module.js');
  for (const name of ['languageDefinitions', 'LANGUAGE_IDS', 'monaco.languages.register']) {
    assert.ok(frontend.includes(name), `the frontend module names ${name}`);
  }
});

test('the package manifest is named jawata-ide-java and its theiaExtensions name both modules', () => {
  const manifest = JSON.parse(text('package.json'));
  assert.equal(manifest.name, 'jawata-ide-java');
  const entries = JSON.stringify(manifest.theiaExtensions);
  assert.ok(entries.includes('src/browser/java-frontend-module'), entries);
  assert.ok(entries.includes('src/node/java-backend-module'), entries);
});

test('no file of the package holds the forbidden plugin or platform text', () => {
  // The forbidden strings are joined here so that this file does not hold them itself.
  const forbidden = ['@jawata' + '/', '@theia' + '/ai-'];
  for (const file of filesUnder(PKG)) {
    const body = readFileSync(join(PKG, file), 'utf8');
    for (const word of forbidden) {
      assert.ok(!body.includes(word), `${file} holds ${word}`);
    }
  }
  for (const file of filesUnder(join(PKG, 'src'))) {
    const body = readFileSync(join(PKG, file), 'utf8');
    for (const word of ['process.platform', 'isOSX', 'isWindows', 'isLinux']) {
      assert.ok(!body.includes(word), `${file} holds ${word}`);
    }
  }
});

test('the root package.json lists jawata-ide-java among its dependencies', () => {
  const root = JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8'));
  assert.equal(root.dependencies?.['jawata-ide-java'] !== undefined, true);
});
