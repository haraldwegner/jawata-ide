import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const readRoot = (rel) => readFileSync(path.join(root, rel), 'utf8');

const pagePath = '../src/browser/jawata-notices-page.js';

test('(a) buildNoticesPage gives one string with Arby, the MIT grant, Microsoft and the Theia heading', async () => {
    const { buildNoticesPage, THEIA_NOTICE_FILES } = await import(pagePath);
    const ours = readRoot('notices/jawata-ide/NOTICE.md');
    const theia = THEIA_NOTICE_FILES.map(name => ({ name, text: readRoot(path.join('notices/theia', name)) }));
    const page = buildNoticesPage({ ours, theia });
    assert.equal(typeof page, 'string');
    for (const needle of ['Copyright (c) 2023 Arby', 'Permission is hereby granted, free of charge', 'Microsoft Corporation', '# Notices for Eclipse Theia']) {
        assert.ok(page.includes(needle), `page lacks: ${needle}`);
    }
});

test('(b) the page starts with ours, then the Theia heading, then each entry as a ## heading in the given order', async () => {
    const { buildNoticesPage } = await import(pagePath);
    const ours = 'OURS TEXT';
    const theia = [{ name: 'A.txt', text: 'AAA' }, { name: 'B.txt', text: 'BBB' }];
    const page = buildNoticesPage({ ours, theia });
    assert.ok(page.startsWith(ours));
    const heading = '# Eclipse Theia (notices/theia/)';
    const iHeading = page.indexOf('\n\n' + heading + '\n');
    assert.ok(iHeading > ours.length - 1, 'Theia heading comes after ours');
    const iA = page.indexOf('\n\n## A.txt\n\nAAA');
    const iB = page.indexOf('\n\n## B.txt\n\nBBB');
    assert.ok(iA > iHeading, 'entry A after the Theia heading');
    assert.ok(iB > iA, 'entry B after entry A');
});

test('(c) buildNoticesPage leaves its arguments unchanged and gives the same string twice', async () => {
    const { buildNoticesPage } = await import(pagePath);
    const input = { ours: 'OURS', theia: [{ name: 'X', text: 'x' }] };
    const before = JSON.stringify(input);
    const first = buildNoticesPage(input);
    const second = buildNoticesPage(input);
    assert.equal(JSON.stringify(input), before);
    assert.equal(first, second);
});

test('(d) THEIA_NOTICE_FILES starts with NOTICE.md and holds exactly the files of notices/theia/', async () => {
    const { THEIA_NOTICE_FILES } = await import(pagePath);
    assert.equal(THEIA_NOTICE_FILES[0], 'NOTICE.md');
    const onDisk = readdirSync(path.join(root, 'notices/theia')).sort();
    assert.deepEqual([...THEIA_NOTICE_FILES].sort(), onDisk);
});

test('(e) the contribution has the command, the category, the label and a pre view; the page module names the two notice paths; the module binds CommandContribution', () => {
    const contribution = readRoot('packages/jawata-ide-theme/src/browser/jawata-notices-contribution.js');
    for (const needle of ['jawata-ide.showThirdPartyNotices', 'jawata-ide', 'Show Third-Party Notices', "createElement('pre'"]) {
        assert.ok(contribution.includes(needle), `contribution lacks: ${needle}`);
    }
    const page = readRoot('packages/jawata-ide-theme/src/browser/jawata-notices-page.js');
    for (const needle of ['notices/jawata-ide/NOTICE.md', 'notices/theia']) {
        assert.ok(page.includes(needle), `page module lacks: ${needle}`);
    }
    const moduleText = readRoot('packages/jawata-ide-theme/src/browser/jawata-ultra-frontend-module.js');
    assert.ok(moduleText.includes('CommandContribution'));
    assert.ok(moduleText.includes('jawata-notices-contribution'));
});

// A fake file reader: answers the text for each absolute path it knows, and records the paths it was asked for, in order.
function fakeReader(answers) {
    const asked = [];
    const readText = async (p) => {
        asked.push(p);
        const answer = answers[p];
        if (answer instanceof Error) { throw answer; }
        if (answer === undefined) { throw new Error(`no such file ${p}`); }
        return answer;
    };
    return { readText, asked };
}

const fakeRoot = '/tmp/fake-notices-root';

test('(f) loadNoticesPage reads ours then each Theia file in order and gives the text buildNoticesPage gives for the same texts', async () => {
    const { loadNoticesPage, buildNoticesPage, THEIA_NOTICE_FILES } = await import(pagePath);
    const ours = 'OURS TEXT';
    const answers = { [`${fakeRoot}/notices/jawata-ide/NOTICE.md`]: ours };
    for (const name of THEIA_NOTICE_FILES) { answers[`${fakeRoot}/notices/theia/${name}`] = `text of ${name}`; }
    const { readText, asked } = fakeReader(answers);
    const page = await loadNoticesPage({ root: fakeRoot, readText });
    const expected = buildNoticesPage({ ours, theia: THEIA_NOTICE_FILES.map(name => ({ name, text: `text of ${name}` })) });
    assert.equal(page, expected);
    assert.deepEqual(asked, [`${fakeRoot}/notices/jawata-ide/NOTICE.md`, ...THEIA_NOTICE_FILES.map(name => `${fakeRoot}/notices/theia/${name}`)]);
});

test('(g) a Theia file that cannot be read is named by its path and its error, and the other files are still in the page', async () => {
    const { loadNoticesPage, THEIA_NOTICE_FILES } = await import(pagePath);
    const answers = { [`${fakeRoot}/notices/jawata-ide/NOTICE.md`]: 'OURS TEXT' };
    for (const name of THEIA_NOTICE_FILES) { answers[`${fakeRoot}/notices/theia/${name}`] = `text of ${name}`; }
    const missing = `${fakeRoot}/notices/theia/LICENSE-MIT.txt`;
    answers[missing] = new Error('ENOENT');
    const page = await loadNoticesPage({ root: fakeRoot, readText: fakeReader(answers).readText });
    assert.ok(page.includes(`could not read ${missing}: ENOENT`), 'the page names the missing file and its error');
    for (const name of THEIA_NOTICE_FILES.filter(n => n !== 'LICENSE-MIT.txt')) {
        assert.ok(page.includes(`text of ${name}`), `the page still holds ${name}`);
    }
    assert.ok(page.includes('OURS TEXT'), 'the page still holds ours');
});

test('(h) when our own notice cannot be read the page starts with the path and the error, and still holds the Theia files', async () => {
    const { loadNoticesPage, THEIA_NOTICE_FILES } = await import(pagePath);
    const ours = `${fakeRoot}/notices/jawata-ide/NOTICE.md`;
    const answers = { [ours]: new Error('EACCES') };
    for (const name of THEIA_NOTICE_FILES) { answers[`${fakeRoot}/notices/theia/${name}`] = `text of ${name}`; }
    const page = await loadNoticesPage({ root: fakeRoot, readText: fakeReader(answers).readText });
    assert.ok(page.startsWith(`could not read ${ours}: `), `page starts with: ${page.slice(0, 80)}`);
    assert.ok(page.includes('EACCES'), 'the page carries the error message');
    for (const name of THEIA_NOTICE_FILES) {
        assert.ok(page.includes(`text of ${name}`), `the page still holds ${name}`);
    }
});

test('(i) when every file answers empty, the page is not empty and names each of the six paths as empty', async () => {
    const { loadNoticesPage, THEIA_NOTICE_FILES } = await import(pagePath);
    const paths = [`${fakeRoot}/notices/jawata-ide/NOTICE.md`, ...THEIA_NOTICE_FILES.map(name => `${fakeRoot}/notices/theia/${name}`)];
    const answers = Object.fromEntries(paths.map(p => [p, '']));
    const page = await loadNoticesPage({ root: fakeRoot, readText: fakeReader(answers).readText });
    assert.notEqual(page.trim(), '');
    for (const p of paths) {
        assert.ok(page.includes(`could not read ${p}: the file is empty`), `the page names ${p} as empty`);
    }
});

test('(j) the contribution asks for its first draw, calls loadNoticesPage, and no longer carries the old reading message', () => {
    const contribution = readRoot('packages/jawata-ide-theme/src/browser/jawata-notices-contribution.js');
    assert.ok(contribution.includes('this.update()'), 'the widget asks for its first draw');
    assert.ok(contribution.includes('loadNoticesPage'), 'the command reads through loadNoticesPage');
    assert.ok(!contribution.includes('Could not be read'), 'the old message is gone');
});
