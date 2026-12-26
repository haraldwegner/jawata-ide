// The jawata trim: the Testing view is closed on the left side bar at the first layout, and .md files are shown as Markdown.
// Theia's own contributions stay in place; this module only adds the Markdown record to Monaco and closes the Testing view.
import * as monaco from '@theia/monaco-editor-core';
import { ContainerModule, inject, injectable, decorate } from '@theia/core/shared/inversify';
import { ApplicationShell, FrontendApplicationContribution } from '@theia/core/lib/browser';
import { MARKDOWN_LANGUAGE, TESTING_VIEW_ID, visibleViews } from './trim-decision.js';

class JawataTrim {
  constructor(shell) {
    this.shell = shell;
  }

  onDidInitializeLayout() {
    const ids = this.shell.getWidgets('left').map(widget => widget.id);
    const keep = new Set(visibleViews(ids));
    for (const id of ids) {
      if (!keep.has(id)) {
        this.shell.closeWidget(id);
      }
    }
  }

  onStart() {
    const known = monaco.languages.getLanguages().map(language => language.id);
    if (!known.includes(MARKDOWN_LANGUAGE.id)) {
      monaco.languages.register({ ...MARKDOWN_LANGUAGE });
    }
  }
}
decorate(injectable(), JawataTrim);
decorate(inject(ApplicationShell), JawataTrim, 0);

export default new ContainerModule((bind) => {
  bind(JawataTrim).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(JawataTrim);
});

export { TESTING_VIEW_ID };
