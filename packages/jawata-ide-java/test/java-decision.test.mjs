// Tests the decision code of jawata-ide-java, the pinned lists it imports, and the text of the package's own files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isBlocked, languageDefinitions, pluginIdOf, routerConfigFor } from '../src/common/java-decision.js';
import { LANGUAGE_IDS, RIVAL_EXTENSIONS } from '../src/common/pinned-lists.js';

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
