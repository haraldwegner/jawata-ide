// The electron main wiring of jawata-ide: at start one update check is offered (JawataUpdateContribution), not awaited.
// Theia's ElectronMainApplication is rebound to a subclass that draws the title bar itself on every
// platform. It replaces two methods of node_modules/@theia/core/lib/electron-main/electron-main-application.js (Theia 1.78.1):
//   getTitleBarStyle(config), lines 201-217: Theia returns 'native' on macOS (line 205); here it is titleBarStyleFor(), always 'custom';
//   setTitleBarStyle(webContents, style), lines 220-222: Theia sets useNativeWindowFrame to its macOS test or style === 'native'; here it is
//   usesNativeFrame(style), which ignores the platform, and then saveState(webContents) as Theia's method does.
//   getDefaultOptions(), electron-main-application.js lines 419-438: Theia's window options; here the relative window icon is resolved
//   against the project path by withAbsoluteIcon(), and the rest of the options stay as Theia builds them.
import { ContainerModule, decorate, injectable } from '@theia/core/shared/inversify';
import { ElectronMainApplication, ElectronMainApplicationContribution } from '@theia/core/lib/electron-main/electron-main-application';
import { app, dialog, shell } from 'electron';
import { titleBarStyleFor, usesNativeFrame } from './title-bar.js';
import { withAbsoluteIcon } from './window-icon.js';
import { offerUpdate } from './update-offer.js';
import { updateAddress } from './update-address.js';
import { installedVersion, readVersionFile, showUpdateOffer } from './update-notifier.js';
import { machinePlatformKey } from '../../../../update/update-check.mjs';

// The address is read once at module load, through updateAddress().
const versionFile = updateAddress(process.env);

class JawataElectronMainApplication extends ElectronMainApplication {
  getTitleBarStyle(config) {
    return titleBarStyleFor();
  }

  setTitleBarStyle(webContents, style) {
    this.useNativeWindowFrame = usesNativeFrame(style);
    this.saveState(webContents);
  }

  getDefaultOptions() {
    return withAbsoluteIcon(super.getDefaultOptions(), this.globals.THEIA_APP_PROJECT_PATH);
  }
}
decorate(injectable(), JawataElectronMainApplication);

// At start the one update check is offered without waiting for the network; a failure is swallowed.
class JawataUpdateContribution {
  onStart() {
    offerUpdate({
      installedVersion: installedVersion({ app }),
      platform: machinePlatformKey(),
      versionFile,
      read: readVersionFile,
      notify: (offer) => showUpdateOffer(offer, { dialog, shell }),
    }).catch(() => {});
  }
}
decorate(injectable(), JawataUpdateContribution);

export default new ContainerModule((bind, unbind, isBound, rebind) => {
  rebind(ElectronMainApplication).to(JawataElectronMainApplication).inSingletonScope();
  bind(ElectronMainApplicationContribution).to(JawataUpdateContribution).inSingletonScope();
});
