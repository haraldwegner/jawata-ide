// The electron main wiring of jawata-ide: Theia's ElectronMainApplication is rebound to a subclass that draws the title bar itself on every
// platform. It replaces two methods of node_modules/@theia/core/lib/electron-main/electron-main-application.js (Theia 1.78.1):
//   getTitleBarStyle(config), lines 201-217: Theia returns 'native' on macOS (line 205); here it is titleBarStyleFor(), always 'custom';
//   setTitleBarStyle(webContents, style), lines 220-222: Theia sets useNativeWindowFrame to its macOS test or style === 'native'; here it is
//   usesNativeFrame(style), which ignores the platform, and then saveState(webContents) as Theia's method does.
import { ContainerModule, decorate, injectable } from '@theia/core/shared/inversify';
import { ElectronMainApplication } from '@theia/core/lib/electron-main/electron-main-application';
import { titleBarStyleFor, usesNativeFrame } from './title-bar.js';

class JawataElectronMainApplication extends ElectronMainApplication {
  getTitleBarStyle(config) {
    return titleBarStyleFor();
  }

  setTitleBarStyle(webContents, style) {
    this.useNativeWindowFrame = usesNativeFrame(style);
    this.saveState(webContents);
  }
}
decorate(injectable(), JawataElectronMainApplication);

export default new ContainerModule((bind, unbind, isBound, rebind) => {
  rebind(ElectronMainApplication).to(JawataElectronMainApplication).inSingletonScope();
});
