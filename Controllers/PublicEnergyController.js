import AbstractPublicApiController from './AbstractPublicApiController.js';

class PublicEnergyController extends AbstractPublicApiController {
    static CONTROLLER_NAME = 'Energy';
    static CONTROLLER_ALIAS = 'PublicEnergy';

    async orderResult(payload = {}) {
        const result = await super.post('OrderResult', payload);
        this.saveArtifact('orderResult', result, payload?.Id || 'public');
        return result;
    }
}

export default new PublicEnergyController();
