// The electron frontend wiring of jawata-ide: Theia's ElectronMenuContribution is rebound to a subclass whose setMenu replaces lines 191-200 of
// node_modules/@theia/core/lib/electron-browser/menu/electron-menu-contribution.js (Theia 1.78.1). Theia makes the custom title bar only when the
// system is not macOS; here the plan of title-bar-plan.js decides, from the style, the menu bar and the platform read once from navigator.platform.
// A macOS run is not possible in this repository's checks: the rebind is exercised only by the window run on Linux.
import { ContainerModule, decorate, inject, injectable } from '@theia/core/shared/inversify';
import { ElectronMenuContribution } from '@theia/core/lib/electron-browser/menu/electron-menu-contribution';
import { ElectronMainMenuFactory } from '@theia/core/lib/electron-browser/menu/electron-main-menu-factory';
import { DefaultFileDialogService, FileDialogService } from '@theia/filesystem/lib/browser/file-dialog/file-dialog-service';
import { platformOf, titleBarPlan } from './title-bar-plan.js';

class JawataElectronMenuContribution extends ElectronMenuContribution {
  constructor(factory) {
    super(factory);
  }

  setMenu(app) {
    this.hideTopPanel(app);
    const plan = titleBarPlan({ style: this.titleBarStyle, platform: platformOf(navigator.platform), hasMenuBar: Boolean(this.menuBar) });
    if (plan.customTitleBar) {
      this.createCustomTitleBar(app);
    }
    if (plan.nativeMenu) {
      this.factory.setMenuBar();
    }
  }
}
decorate(injectable(), JawataElectronMenuContribution);
decorate(inject(ElectronMainMenuFactory), JawataElectronMenuContribution, 0);

export default new ContainerModule((bind, unbind, isBound, rebind) => {
  rebind(ElectronMenuContribution).to(JawataElectronMenuContribution).inSingletonScope();
  // Theia's electron file dialog module (node_modules/@theia/filesystem/lib/electron-browser/file-dialog/electron-file-dialog-module.js lines 20-21)
  // rebinds FileDialogService to the operating system's own dialog. This package depends on @theia/filesystem, so this module loads after that
  // one and the rebind below wins: open, save and folder pick use Theia's own pop-up inside the window. Menus and the title bar are not touched.
  rebind(FileDialogService).toService(DefaultFileDialogService);
});
