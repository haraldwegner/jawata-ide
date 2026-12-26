// The jawata side bars: the vertical activity bar sits on top of the left side bar and the right activity bar on top of the right side bar.
// Theia's side panel handler is replaced through its own binding; no file inside Theia's packages is edited.
import { SidePanelHandler } from '@theia/core/lib/browser/shell';
import { ContainerModule, injectable, decorate } from '@theia/core/shared/inversify';
import { layoutFor, firstOverflowingTab, stripFloorWidth, LAYOUT_CSS } from './layout-decision.js';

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
      this.jawataStrip = strip;
    }
    return panel;
  }

  // A collapsed side panel gets its width from the strip: Lumino's BoxLayout takes the minimum width of the container from its children, and with the strip on top the stock 48px of the strip's min-width no longer holds the panel open (28l S9b round 3).
  applyStripFloor() {
    if (!this.jawataStrip || !this.container || !this.tabBar) {
      return;
    }
    const floor = stripFloorWidth({
      collapsed: this.container.hasClass('theia-mod-collapsed'),
      tabCount: this.tabBar.titles.length,
      menuCount: this.jawataMenus ?? 0,
      tabWidth: 48,
    });
    this.jawataStrip.style.minWidth = floor + 'px';
    this.container.fit();
  }

  refresh() {
    super.refresh();
    this.applyStripFloor();
  }

  addTopMenu(menu) {
    super.addTopMenu(menu);
    this.jawataMenus = (this.jawataMenus ?? 0) + 1;
    this.applyStripFloor();
  }

  addBottomMenu(menu) {
    super.addBottomMenu(menu);
    this.jawataMenus = (this.jawataMenus ?? 0) + 1;
    this.applyStripFloor();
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
