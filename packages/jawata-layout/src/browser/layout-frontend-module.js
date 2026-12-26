// The jawata side bars: the vertical activity bar sits on top of the left side bar and the right activity bar on top of the right side bar.
// Theia's side panel handler is replaced through its own binding; no file inside Theia's packages is edited.
import { SidePanelHandler } from '@theia/core/lib/browser/shell';
import { ApplicationShell, CommonMenus, FrontendApplicationContribution, KeybindingContribution, StorageService } from '@theia/core/lib/browser';
import { MenuContribution } from '@theia/core/lib/common/menu';
import { ContainerModule, injectable, inject, decorate } from '@theia/core/shared/inversify';
import { layoutFor, firstOverflowingTab, stripFloorWidth, defaultLeftWidth, leftStartPlan, wholeBarHidden, TOGGLE_LEFT_COMMAND_ID, TOGGLE_LEFT_KEYBINDING, LAYOUT_CSS } from './layout-decision.js';

// The id of Theia's Explorer view container (node_modules/@theia/navigator/lib/browser/navigator-widget-factory.js line 23).
const EXPLORER_VIEW_CONTAINER_ID = 'explorer-view-container';
const TAB_WIDTH = 48;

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

  // The left side bar's first size is the whole icon row (defaultLeftWidth), where Theia would take a fraction of the window.
  getDefaultPanelSize() {
    if (this.side !== 'left') {
      return super.getDefaultPanelSize();
    }
    return defaultLeftWidth({ tabCount: this.tabBar.titles.length });
  }

  // A collapsed side panel gets its width from the strip: Lumino's BoxLayout takes the minimum width of the container from its children, and with the strip on top the stock 48px of the strip's min-width no longer holds the panel open (28l S9b round 3).
  applyStripFloor() {
    if (!this.jawataStrip || !this.container || !this.tabBar) {
      return;
    }
    const collapsed = this.container.hasClass('theia-mod-collapsed');
    const counts = { tabCount: this.tabBar.titles.length, menuCount: this.jawataMenus ?? 0, tabWidth: TAB_WIDTH };
    const floor = stripFloorWidth({ collapsed, ...counts });
    this.jawataStrip.style.minWidth = floor + 'px';
    this.container.fit();
  }

  refresh() {
    // Theia's refresh sizes a shown container, so a left bar with a current tab is shown before it runs.
    if (this.side === 'left' && this.tabBar.currentTitle !== null) {
      this.container.setHidden(false);
    }
    super.refresh();
    this.applyStripFloor();
    // A collapsed left side bar hides the whole bar, its icon row included; Ctrl+B and the View entry bring it back.
    if (wholeBarHidden({ side: this.side, collapsed: this.tabBar.currentTitle === null })) {
      this.container.setHidden(true);
    }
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

/**
 * On a first start the Explorer opens in the left side bar once the layout is initialised. A saved layout, restored by Theia, is left as it was.
 * The saved layout is the value Theia keeps under the storage key 'layout' (node_modules/@theia/core/lib/browser/shell/shell-layout-restorer.js line 65).
 */
class JawataStartContribution {
  constructor(shell, storage) {
    this.shell = shell;
    this.storage = storage;
  }

  async onDidInitializeLayout() {
    const hasSavedLayout = (await this.storage.getData('layout')) !== undefined;
    // The plan does not depend on the workspace: with no folder the Explorer says so and offers Open Folder.
    const plan = leftStartPlan({ hasSavedLayout, hasWorkspace: false });
    if (plan.openExplorer) {
      this.shell.leftPanelHandler.activate(EXPLORER_VIEW_CONTAINER_ID);
    }
  }
}
decorate(injectable(), JawataStartContribution);
decorate(inject(ApplicationShell), JawataStartContribution, 0);
decorate(inject(StorageService), JawataStartContribution, 1);

// Theia's own command that folds and unfolds the left panel is given a key and a View menu entry; Theia has neither.
class JawataToggleLeftContribution {
  registerKeybindings(keybindings) {
    keybindings.registerKeybinding({ command: TOGGLE_LEFT_COMMAND_ID, keybinding: TOGGLE_LEFT_KEYBINDING });
  }

  registerMenus(menus) {
    menus.registerMenuAction(CommonMenus.VIEW_APPEARANCE_SUBMENU_BAR, { commandId: TOGGLE_LEFT_COMMAND_ID, order: '0' });
  }
}
decorate(injectable(), JawataToggleLeftContribution);

if (typeof document !== 'undefined' && !document.getElementById('jawata-layout')) {
  const style = document.createElement('style');
  style.id = 'jawata-layout';
  style.textContent = LAYOUT_CSS;
  document.head.append(style);
}

export default new ContainerModule((bind, unbind, isBound, rebind) => {
  rebind(SidePanelHandler).to(JawataSidePanelHandler);
  bind(FrontendApplicationContribution).to(JawataStartContribution).inSingletonScope();
  bind(JawataToggleLeftContribution).toSelf().inSingletonScope();
  bind(KeybindingContribution).toService(JawataToggleLeftContribution);
  bind(MenuContribution).toService(JawataToggleLeftContribution);
});
