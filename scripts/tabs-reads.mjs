// Pure verdict over the toolbar buttons and the double-click on an editor tab: the buttons must be drawn at least MIN_BUTTON_PX square,
// and a double-click maximizes the editor area and a second one restores it.
export const MIN_BUTTON_PX = 24;

function buttonLine(name, button) {
    if (button === null || button === undefined) return `READ ${name} button: FAIL not found`;
    if (button.width >= MIN_BUTTON_PX && button.height >= MIN_BUTTON_PX) return `READ ${name} button: ok`;
    return `READ ${name} button: FAIL size ${button.width}x${button.height}px is below ${MIN_BUTTON_PX}px`;
}

export function tabsVerdict(readings) {
    const { back, forward, before, afterFirst, afterSecond } = readings;
    const lines = [buttonLine('back', back), buttonLine('forward', forward)];

    if (afterFirst === null || afterFirst === undefined) {
        lines.push('READ maximize: FAIL no tab to double-click');
    } else if (before === false && afterFirst === true) {
        lines.push('READ maximize: ok');
    } else if (before === true) {
        lines.push('READ maximize: FAIL the area was already maximized');
    } else {
        lines.push('READ maximize: FAIL the first double-click did not maximize');
    }

    if (afterSecond === null || afterSecond === undefined) {
        lines.push('READ restore: FAIL no tab to double-click');
    } else if (afterFirst === true && afterSecond === false) {
        lines.push('READ restore: ok');
    } else {
        lines.push('READ restore: FAIL the second double-click did not restore');
    }

    return { lines, failed: lines.some(line => line.includes(': FAIL')) };
}

// The page's console and error messages, as lines for the output of a FAIL: at most 20, in order; each line break becomes one space, and a text
// over 300 characters is cut to its first 300 and ...
export function formatConsoleLines(messages) {
    return messages.slice(0, 20).map((message) => {
        const flat = message.text.replace(/[\r\n]+/g, ' ');
        const text = flat.length > 300 ? `${flat.slice(0, 300)}...` : flat;
        return `console: [${message.type}] ${text}`;
    });
}

// The click and dblclick events that reached the page, as lines for the output of a FAIL: at most 10, in order.
export function formatProbeLines(events) {
    if (events.length === 0) return ['probe: no click or dblclick event reached the page'];
    return events.slice(0, 10).map((event) => `probe: ${event.type} detail=${event.detail} target=${event.target}`);
}

// The handler of the first editor tab for a FAIL: `tab handler: <tag>#<id> ondblclick=<function|none>`, or `tab handler: no tab`.
export function formatHandlerLine(handler) {
    if (handler === null || handler === undefined) return 'tab handler: no tab';
    return `tab handler: ${handler.target} ondblclick=${handler.ondblclick}`;
}

// The elements that carry the class theia-maximized after the first or second double-click; `label` is `first` or `second`.
export function formatMaximizedLine(label, tags) {
    return `maximized elements after ${label} double-click: ${tags.length === 0 ? 'none' : tags.join(' ')}`;
}

// The computed display of the maximize div after the first double-click, or `no element` when it is not found.
export function formatDisplayLine(display) {
    if (display === null || display === undefined) return 'maximize display: no element';
    return `maximize display: ${display}`;
}

// The parent of the main area before and after the first double-click: two lines, `none` where a parent is not found.
export function formatParentLines(before, after) {
    return [
        `main area parent before: ${before === null || before === undefined ? 'none' : before}`,
        `main area parent after: ${after === null || after === undefined ? 'none' : after}`,
    ];
}

// One reading per element that matches the area selector: null when there are none, true when any element carries the class.
export function maximizedFrom(flags) {
    if (flags.length === 0) return null;
    return flags.some((flag) => flag === true);
}

// The three readings of the maximize check as one line; String() prints null and undefined as they are.
export function formatReadingsLine(before, afterFirst, afterSecond) {
    return `readings: before=${String(before)} afterFirst=${String(afterFirst)} afterSecond=${String(afterSecond)}`;
}

// The number of elements that match the area selector, as one line.
export function formatAreaMatchesLine(count) {
    return `area matches: ${String(count)}`;
}
