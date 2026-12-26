// Pure verdict over the three texts read from the running window: the window title, the About text and the welcome page text.
// A missing reading (null) is a FAIL: it was not read.
export function brandVerdict(readings) {
    const { title, about, welcome } = readings;
    const lines = [];

    if (title === null || title === undefined) {
        lines.push('READ title: FAIL not read');
    } else if (title.includes('jawata-ide')) {
        lines.push('READ title: ok');
    } else {
        lines.push(`READ title: FAIL the window title is "${title}", it does not hold jawata-ide`);
    }

    if (about === null || about === undefined) {
        lines.push('READ about: FAIL not read');
    } else {
        const missing = [];
        if (!about.includes('jawata-ide')) missing.push('jawata-ide');
        if (!about.includes('0.0.0')) missing.push('0.0.0');
        lines.push(missing.length === 0 ? 'READ about: ok' : `READ about: FAIL missing ${missing.join(', ')}`);
    }

    if (welcome === null || welcome === undefined) {
        lines.push('READ welcome: FAIL not read');
    } else {
        const wrong = [];
        if (!welcome.includes('Welcome to jawata-ide')) wrong.push('does not hold "Welcome to jawata-ide"');
        if (welcome.includes('Building a New Extension')) wrong.push('holds "Building a New Extension"');
        lines.push(wrong.length === 0 ? 'READ welcome: ok' : `READ welcome: FAIL ${wrong.join('; ')}`);
    }

    return { lines, failed: lines.some(line => line.includes(': FAIL')) };
}
