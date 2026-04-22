import AbstractPublicApiController from './AbstractPublicApiController.js';

class PublicCurrencyController extends AbstractPublicApiController {
    static CONTROLLER_NAME = 'Currency';
    static CONTROLLER_ALIAS = 'PublicCurrency';

    async list(payload = {}) {
        const result = await super.post('List', payload);
        this.saveArtifact('list', result, 'public');
        return result;
    }
}

export default new PublicCurrencyController();
