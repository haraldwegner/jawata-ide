// The jawata panels: the rounded stylesheet of panels-style.js is put into the page once, and once the layout is built the gap between the areas is
// set on the split panels (panels-layout.js), the spacing Lumino honours between its boxes.
import { ContainerModule } from '@theia/core/shared/inversify';
import { FrontendApplicationContribution } from '@theia/core/lib/browser';
import { PANELS_CSS } from './panels-style.js';
import { TOOLBAR_CSS } from './toolbar-style.js';
import { applyPanelSpacing } from './panels-layout.js';

if (typeof document !== 'undefined' && !document.getElementById('jawata-panels')) {
  const style = document.createElement('style');
  style.id = 'jawata-panels';
  style.textContent = PANELS_CSS + TOOLBAR_CSS;
  document.head.append(style);
}

export default new ContainerModule((bind) => {
  bind(FrontendApplicationContribution).toConstantValue({
    onDidInitializeLayout(app) {
      applyPanelSpacing(app.shell);
    },
  });
});
