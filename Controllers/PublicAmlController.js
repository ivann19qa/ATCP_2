import AbstractPublicApiController from './AbstractPublicApiController.js';

class PublicAmlController extends AbstractPublicApiController {
    static CONTROLLER_NAME = 'Aml';
    static CONTROLLER_ALIAS = 'PublicAml';

    async check(payload = {}) {
        const result = await super.get('Check', payload);
        this.saveArtifact('check', result, payload?.Address || 'public');
        return result;
    }

    async checkStatus(payload = {}) {
        const result = await super.get('CheckStatus', payload);
        this.saveArtifact('checkStatus', result, payload?.Address || payload?.Id || 'public');
        return result;
    }
}

export default new PublicAmlController();
