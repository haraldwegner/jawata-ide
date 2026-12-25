// Assembles packages/plugin-ext from the pinned @theia/plugin-ext tarball, or checks it (--check).
// Node built-ins only. The tarball is fetched when absent, its sha-256 is held to vsix-hashes.json (the `tarballs` key).
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pin = JSON.parse(fs.readFileSync(path.join(repoRoot, 'vsix-hashes.json'), 'utf8')).tarballs['@theia/plugin-ext'];
const TARBALL_DIR = '/tmp/28l-ide-plugin-ext-tarball';
const TARBALL = path.join(TARBALL_DIR, 'theia-plugin-ext-1.78.1.tgz');
const NPM_CACHE = '/tmp/28l-ide-npm-cache';
const SRC = path.join(repoRoot, 'scripts', 'plugin-ext-src');
const TARGET = path.join(repoRoot, 'packages', 'plugin-ext');
const BROWSER = path.join('lib', 'main', 'browser');
const REPLACED = ['lm-main.js', 'lm-main.d.ts', 'lm-tool-main.js', 'lm-tool-main.d.ts'];
const DELETED_LIB = ['lm-main', 'lm-tool-main', 'lm-tool-main.spec'].flatMap((n) =>
  ['.js', '.js.map', '.d.ts', '.d.ts.map'].map((e) => path.join(BROWSER, n + e)));
const DELETED_SRC = ['lm-main.ts', 'lm-tool-main.ts', 'lm-tool-main.spec.ts'].map((f) => path.join('src', 'main', 'browser', f));
const AI_TEXT = Buffer.from('@theia/ai-');

const sha256 = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

// Fetches the tarball when absent and holds its hash to the pin; a differing hash stops the run.
function ensureTarball() {
  if (!fs.existsSync(TARBALL)) {
    fs.mkdirSync(TARBALL_DIR, { recursive: true });
    fs.mkdirSync(NPM_CACHE, { recursive: true });
    execFileSync('bash', ['build/with-node.sh', 'npm', 'pack', '@theia/plugin-ext@1.78.1', '--pack-destination', TARBALL_DIR,
      '--cache', NPM_CACHE, '--no-audit', '--no-fund'], { cwd: repoRoot, stdio: 'inherit' });
  }
  const hash = sha256(TARBALL);
  if (hash !== pin.sha256) {
    console.log('plugin-ext: tarball hash differs');
    process.exit(1);
  }
  return hash;
}

// Extracts the tarball into a fresh folder; answers the package folder inside it.
function extractPristine(into) {
  fs.mkdirSync(into, { recursive: true });
  execFileSync('tar', ['-xzf', TARBALL, '-C', into]);
  return path.join(into, 'package');
}

// The change itself, applied to an extracted package folder in place: the two ai manifest dependencies go, the lm-main and
// lm-tool-main files and their specs go, and the four replacement files are copied in beside where the originals were.
function transform(pkgDir) {
  const manifestPath = path.join(pkgDir, 'package.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  for (const key of ['@theia/ai-core', '@theia/ai-mcp']) {
    if (manifest.dependencies) delete manifest.dependencies[key];
  }
  // npm installs the devDependencies of a workspace package, and @theia/ext-scripts is not published (404); the lib is built already.
  delete manifest.devDependencies;
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  for (const rel of [...DELETED_LIB, ...DELETED_SRC]) fs.rmSync(path.join(pkgDir, rel), { force: true });
  for (const f of REPLACED) fs.copyFileSync(path.join(SRC, f), path.join(pkgDir, BROWSER, f));
  return pkgDir;
}

// Every file under root, as paths relative to root, sorted.
function walk(root) {
  const out = [];
  if (!fs.existsSync(root)) return out;
  const visit = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(full);
      else out.push(path.relative(root, full));
    }
  };
  visit(root);
  return out.sort();
}

const same = (a, b) => fs.readFileSync(a).equals(fs.readFileSync(b));

function assemble() {
  const sha = ensureTarball();
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'plugin-ext-assemble-'));
  const pkg = transform(extractPristine(path.join(work, 'assembled')));
  fs.rmSync(TARGET, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(TARGET), { recursive: true });
  fs.cpSync(pkg, TARGET, { recursive: true });
  fs.rmSync(work, { recursive: true, force: true });
  console.log(`plugin-ext: assembled from ${sha}`);
}

function check() {
  const problems = [];
  const report = (line) => {
    problems.push(line);
    console.log(`plugin-ext: ${line}`);
  };
  ensureTarball();
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'plugin-ext-check-'));
  try {
    const pristine = extractPristine(path.join(work, 'pristine'));
    const expected = transform(extractPristine(path.join(work, 'expected')));
    if (!fs.existsSync(TARGET)) {
      report('DIFFERENCE packages/plugin-ext is missing');
    } else {
      // The assembled folder against the transformed copy: missing, extra or byte-different files.
      const expectedFiles = walk(expected);
      const targetFiles = walk(TARGET);
      const targetSet = new Set(targetFiles);
      const expectedSet = new Set(expectedFiles);
      for (const rel of expectedFiles) {
        if (!targetSet.has(rel) || !same(path.join(expected, rel), path.join(TARGET, rel))) report(`DIFFERENCE ${rel}`);
      }
      for (const rel of targetFiles) {
        if (!expectedSet.has(rel)) report(`DIFFERENCE ${rel}`);
      }
      // No file of the assembled folder names the ai packages.
      for (const rel of targetFiles) {
        if (fs.readFileSync(path.join(TARGET, rel)).includes(AI_TEXT)) report(`AI TEXT ${rel}`);
      }
      // Against the pristine extraction, only the allowed files may differ.
      const allowed = new Set(['package.json', ...REPLACED.map((f) => path.join(BROWSER, f)), ...DELETED_LIB, ...DELETED_SRC]);
      const pristineFiles = walk(pristine);
      const pristineSet = new Set(pristineFiles);
      for (const rel of pristineFiles) {
        if (allowed.has(rel)) continue;
        if (!targetSet.has(rel) || !same(path.join(pristine, rel), path.join(TARGET, rel))) report(`DIFFERENCE ${rel}`);
      }
      for (const rel of targetFiles) {
        if (!pristineSet.has(rel)) report(`DIFFERENCE ${rel}`);
      }
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  if (problems.length === 0) {
    console.log('plugin-ext: ok');
    process.exit(0);
  }
  process.exit(1);
}

if (process.argv.includes('--check')) check();
else assemble();
