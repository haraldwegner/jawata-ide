// Unpacks each VSIX named in vsix-hashes.json into plugins/<name>/ with the system unzip.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const folder = process.env.JAWATA_VSIX_DIR;
if (!folder) {
  console.log('UNPACK FAIL JAWATA_VSIX_DIR is not set');
  process.exit(1);
}

const root = process.cwd();
let hashes;
try {
  hashes = JSON.parse(readFileSync(join(root, 'vsix-hashes.json'), 'utf8'));
} catch (err) {
  console.log(`UNPACK FAIL cannot read vsix-hashes.json: ${err.message}`);
  process.exit(1);
}

for (const [name, entry] of Object.entries(hashes.vsix ?? {})) {
  const file = join(folder, entry.file);
  if (!existsSync(file)) {
    console.log(`UNPACK FAIL ${entry.file} is not in JAWATA_VSIX_DIR`);
    process.exit(1);
  }
  const dest = join(root, 'plugins', name);
  try {
    rmSync(dest, { recursive: true, force: true });
    mkdirSync(dest, { recursive: true });
    execFileSync('unzip', ['-q', '-o', file, '-d', dest], { stdio: 'inherit' });
  } catch (err) {
    console.log(`UNPACK FAIL unzip of ${entry.file} into plugins/${name} failed: ${err.message}`);
    process.exit(1);
  }
  if (!existsSync(join(dest, 'extension', 'package.json'))) {
    console.log(`UNPACK FAIL plugins/${name}/extension/package.json is missing after unpack`);
    process.exit(1);
  }
  console.log(`UNPACK ok: ${name} from ${entry.file}`);
}
process.exit(0);
