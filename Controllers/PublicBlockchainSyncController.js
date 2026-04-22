import AbstractPublicApiController from './AbstractPublicApiController.js';

class PublicBlockchainSyncController extends AbstractPublicApiController {
    static CONTROLLER_NAME = 'BlockchainSync';
    static CONTROLLER_ALIAS = 'PublicBlockchainSync';

    async start(payload = {}) {
        const result = await super.post('Start', payload);
        this.saveArtifact('start', result, 'public');
        return result;
    }

    async stop(payload = {}) {
        const result = await super.post('Stop', payload);
        this.saveArtifact('stop', result, 'public');
        return result;
    }
}

export default new PublicBlockchainSyncController();
