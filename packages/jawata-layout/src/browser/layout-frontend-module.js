// The jawata side bars: the vertical activity bar sits on top of the left side bar and the right activity bar on top of the right side bar.
// Theia's side panel handler is replaced through its own binding; no file inside Theia's packages is edited.
import { SidePanelHandler } from '@theia/core/lib/browser/shell';
import { ContainerModule, injectable, decorate } from '@theia/core/shared/inversify';
import { layoutFor, firstOverflowingTab, LAYOUT_CSS } from './layout-decision.js';

class JawataSidePanelHandler extends SidePanelHandler {
  createSideBar() {
    const bar = super.createSideBar();
    const decision = layoutFor(this.side);
    bar.orientation = decision.orientation;
    bar.node.classList.add(decision.sideClass);
    bar.hideOverflowingTabs = () => {
      const tabs = Array.from(bar.contentNode.children);
      const first = firstOverflowingTab(
        tabs.map(tab => ({ offsetLeft: tab.offsetLeft, offsetWidth: tab.offsetWidth })),
        bar.node.clientWidth,
      );
      tabs.forEach((tab, index) => tab.classList.toggle('lm-mod-invisible', first !== -1 && index >= first));
      return first;
    };
    return bar;
  }

  createContainer() {
    const panel = super.createContainer();
    const decision = layoutFor(this.side);
    panel.layout.direction = decision.containerDirection;
    const strip = panel.node.querySelector('.theia-app-sidebar-container');
    if (strip) {
      strip.classList.add(decision.stripClass);
    }
    return panel;
  }
}
decorate(injectable(), JawataSidePanelHandler);

if (typeof document !== 'undefined' && !document.getElementById('jawata-layout')) {
  const style = document.createElement('style');
  style.id = 'jawata-layout';
  style.textContent = LAYOUT_CSS;
  document.head.append(style);
}

export default new ContainerModule((bind, unbind, isBound, rebind) => {
  rebind(SidePanelHandler).to(JawataSidePanelHandler);
});
