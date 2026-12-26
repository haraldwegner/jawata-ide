// The jawata panels: the rounded and inset stylesheet of panels-style.js is put into the page once.
import { ContainerModule } from '@theia/core/shared/inversify';
import { PANELS_CSS } from './panels-style.js';
import { TOOLBAR_CSS } from './toolbar-style.js';

if (typeof document !== 'undefined' && !document.getElementById('jawata-panels')) {
  const style = document.createElement('style');
  style.id = 'jawata-panels';
  style.textContent = PANELS_CSS + TOOLBAR_CSS;
  document.head.append(style);
}

export default new ContainerModule(() => {});
