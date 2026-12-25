// Modified for jawata-ide: no dependency on the Theia ai packages
import { interfaces } from '@theia/core/shared/inversify';
import { RPCProtocol } from '../../common/rpc-protocol.js';
import { LanguageModelToolsMain, LanguageModelToolDto } from '../../common/lm-tool-protocol.js';
export declare class LanguageModelToolsMainImpl implements LanguageModelToolsMain {
    private readonly proxy;
    private readonly toolInvocationRegistry;
    private readonly toolHandleToName;
    constructor(rpc: RPCProtocol, container: interfaces.Container);
    $registerTool(handle: number, name: string, metadata: LanguageModelToolDto, pluginId: string): Promise<void>;
    $unregisterTool(handle: number): void;
    private convertDtoToToolCallResult;
    private convertDataPart;
}
