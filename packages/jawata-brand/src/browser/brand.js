// The jawata brand texts, the mark and its stylesheet. Plain data: no Theia import, no system-specific code.
import { MARK_DATA_URI } from './brand-mark-data.js';

const markSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48">'
    + `<image href="${MARK_DATA_URI}" x="0" y="0" width="48" height="48" preserveAspectRatio="xMidYMid meet"/>`
    + '</svg>';

export const BRAND = {
    name: 'jawata-ide',
    aboutLine: 'jawata-ide: Theia with jawata-chat and jawata-java built in',
    welcomeLine: 'Welcome to jawata-ide',
    markSvg,
    markClass: 'jawata-mark'
};

/** The version line of the About dialog: empty for no version or for 0.0.0, otherwise the version after its label. */
export function versionLine(version) {
    if (!version || version === '0.0.0') {
        return '';
    }
    return `Version: ${version}`;
}

export const BRAND_CSS = [
    '.jawata-mark { display: inline-block; width: 48px; height: 48px; }',
    '.jawata-mark svg { width: 48px; height: 48px; }',
    `#theia\\:icon { background: url("${MARK_DATA_URI}") no-repeat center / contain; }`,
    '.gs-section:has(.codicon-question) { display: none; }'
].join('\n');
