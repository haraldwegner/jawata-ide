import { readdirSync } from 'node:fs';
import path from 'node:path';

const OS_TOKENS = /process\.platform|isOSX|isWindows|isLinux|os\.platform\(/g;
const SOURCE_EXTENSIONS = ['.js', '.mjs', '.ts', '.css'];

export function osBranchesIn(text) {
    return [...text.matchAll(OS_TOKENS)].map(match => match[0]);
}

export function ownSourceFiles(root) {
    const packagesDir = path.join(root, 'packages');
    const files = [];
    for (const name of readdirSync(packagesDir, { withFileTypes: true })) {
        if (!name.isDirectory() || !name.name.startsWith('jawata-')) continue;
        const src = path.join(packagesDir, name.name, 'src');
        collect(src, files);
    }
    return files;
}

function collect(dir, files) {
    let entries;
    try {
        entries = readdirSync(dir, { withFileTypes: true });
    } catch {
        return;
    }
    for (const entry of entries) {
        if (entry.name === 'node_modules') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            collect(full, files);
        } else if (SOURCE_EXTENSIONS.some(ext => entry.name.endsWith(ext))) {
            files.push(full);
        }
    }
}
