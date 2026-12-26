// The jawata trim: the views that stay and the language the editor knows, as plain values with no Theia import.

// The id of the Testing view's container, as @theia/test names it (node_modules/@theia/test/lib/browser/view/test-view-contribution.js:115).
export const TESTING_VIEW_ID = 'test-view-container';

// The Markdown language the editor shows for .md files (Monaco's language record: an id, a name, its extensions and its aliases).
export const MARKDOWN_LANGUAGE = Object.freeze({
  id: 'markdown',
  name: 'Markdown',
  extensions: ['.md', '.markdown'],
  aliases: ['Markdown'],
});

/**
 * The view ids that stay visible: the given ids without the Testing view, in their order.
 * @param viewIds the ids of the views the shell offers
 * @returns the ids that stay
 */
export function visibleViews(viewIds) {
  return viewIds.filter(id => id !== TESTING_VIEW_ID);
}
