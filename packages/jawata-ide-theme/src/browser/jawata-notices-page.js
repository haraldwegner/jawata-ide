// Builds the text of the third-party notices page: our own notice first,
// then the notices Theia ships in notices/theia/. Pure: no import from Theia.

export const THEIA_NOTICE_FILES = [
    'NOTICE.md',
    'LICENSE-EPL',
    'LICENSE-GPL-2.0-ONLY-CLASSPATH-EXCEPTION',
    'LICENSE-MIT.txt',
    'LICENSE-vscode.txt'
];

/**
 * @param {{ ours: string, theia: Array<{ name: string, text: string }> }} input
 * @returns {string}
 */
export function buildNoticesPage({ ours, theia }) {
    let page = ours;
    page += '\n\n# Eclipse Theia (notices/theia/)\n';
    for (const { name, text } of theia) {
        page += '\n\n## ' + name + '\n\n' + text;
    }
    return page;
}

// Reads one notice file; a read that throws, or answers only blanks, becomes a line naming the path.
async function readOrNote(readText, path) {
    let text;
    try {
        text = await readText(path);
    } catch (error) {
        return 'could not read ' + path + ': ' + (error && error.message ? error.message : String(error));
    }
    if (typeof text !== 'string' || text.trim() === '') {
        return 'could not read ' + path + ': the file is empty';
    }
    return text;
}

/**
 * @param {{ root: string, readText: (path: string) => Promise<string> }} input
 * @returns {Promise<string>}
 */
export async function loadNoticesPage({ root, readText }) {
    const ours = await readOrNote(readText, root + '/notices/jawata-ide/NOTICE.md');
    const theia = [];
    for (const name of THEIA_NOTICE_FILES) {
        const text = await readOrNote(readText, root + '/notices/theia/' + name);
        theia.push({ name, text });
    }
    return buildNoticesPage({ ours, theia });
}
