// The Java rival block: the plugin deployer drops a rival extension (redhat.java) from every install path, and the Open VSX
// router keeps the rivals out of the gallery. Both rules come from the pinned list written from the jawata-java manifest.
import { ContainerModule, decorate, injectable } from '@theia/core/shared/inversify';
import { PluginDeployer } from '@theia/plugin-ext/lib/common/plugin-protocol';
import { PluginDeployerImpl } from '@theia/plugin-ext/lib/main/node/plugin-deployer-impl';
import { VSXEnvironment } from '@theia/vsx-registry/lib/common/vsx-environment.js';
import { VSXEnvironmentImpl } from '@theia/vsx-registry/lib/node/vsx-environment-impl.js';
import { RIVAL_EXTENSIONS } from '../common/pinned-lists.js';
import { isBlocked, pluginIdOf, routerConfigFor } from '../common/java-decision.js';

const WHY = 'jawata Java runs the one Java language server';

/** The plugin deployer, with the rival extensions dropped from what it resolves. */
class JawataPluginDeployer extends PluginDeployerImpl {
  async resolvePlugins(plugins, options) {
    const entries = await super.resolvePlugins(plugins, options);
    const kept = [];
    const dropped = [];
    for (const entry of entries) {
      const data = await this.pluginDeployerHandler.getPluginDependencies(entry);
      if (data && isBlocked(pluginIdOf(data.metadata.model), RIVAL_EXTENSIONS)) {
        dropped.push(pluginIdOf(data.metadata.model));
      } else {
        kept.push(entry);
      }
    }
    for (const id of dropped) {
      this.logger.warn(`jawata-ide does not install ${id}: ${WHY}`);
    }
    if (entries.length > 0 && kept.length === 0) {
      throw new Error(`jawata-ide does not install ${dropped.join(', ')}: ${WHY}`);
    }
    return kept;
  }
}
decorate(injectable(), JawataPluginDeployer);

/** The VSX environment, with the rivals added to the Open VSX router config. */
class JawataVSXEnvironment extends VSXEnvironmentImpl {
  async getOvsxRouterConfig() {
    return routerConfigFor(RIVAL_EXTENSIONS, {
      config: await super.getOvsxRouterConfig(),
      registryApiUri: await this.getRegistryApiUri(),
    });
  }
}
decorate(injectable(), JawataVSXEnvironment);

export default new ContainerModule((bind, unbind, isBound, rebind) => {
  rebind(PluginDeployer).to(JawataPluginDeployer).inSingletonScope();
  rebind(VSXEnvironment).to(JawataVSXEnvironment).inSingletonScope();
});
