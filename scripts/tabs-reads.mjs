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
