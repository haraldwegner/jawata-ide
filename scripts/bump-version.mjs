// The one step that writes the product version into package.json: a valid version replaces the version line and no other byte changes.
// Run as a program it takes the version and, optionally, the package.json path (the repository's own by default).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Writes the version into the version line of the package.json at the path; throws, and writes nothing, when the version or the file is not right. */
export function bumpVersion(packageJsonPath, version) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`"${version}" is not a version of three groups of digits, such as 1.2.3`);
  }
  const text = readFileSync(packageJsonPath, 'utf8');
  const parsed = JSON.parse(text);
  if (typeof parsed.version !== 'string') {
    throw new Error(`${packageJsonPath} has no string "version"`);
  }
  const versionLine = /^  "version": "[^"]*",$/m;
  if (!versionLine.test(text)) {
    throw new Error(`${packageJsonPath} has no version line of the form   "version": "...",`);
  }
  writeFileSync(packageJsonPath, text.replace(versionLine, `  "version": "${version}",`));
}

const thisFile = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === thisFile) {
  const [version, given] = process.argv.slice(2);
  const path = given ?? join(dirname(thisFile), '..', 'package.json');
  try {
    bumpVersion(path, version);
    console.log(`version ${version} written to ${path}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
