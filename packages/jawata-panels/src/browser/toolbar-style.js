// The jawata toolbar: the back and forward buttons of the editor toolbar are drawn with the product's rounded style. Plain data, no Theia import.
export const TOOLBAR_BUTTONS = ['textEditor.commands.go.back', 'textEditor.commands.go.forward'];

export const BUTTON_RADIUS_PX = 6;

const selectors = TOOLBAR_BUTTONS.map(id => `.toolbar-item[data-id="${id}"]`).join(',\n');

export const TOOLBAR_CSS = [
    `${selectors} {`,
    `  border-radius: ${BUTTON_RADIUS_PX}px;`,
    '  min-width: 28px;',
    '  min-height: 28px;',
    '}',
    '',
].join('\n');
