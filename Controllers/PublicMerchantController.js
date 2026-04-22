import AbstractPublicApiController from './AbstractPublicApiController.js';

class PublicMerchantController extends AbstractPublicApiController {
    static CONTROLLER_NAME = 'Merchant';
    static CONTROLLER_ALIAS = 'PublicMerchant';

    async get(payload = {}) {
        const result = await super.post('Get', payload);
        this.saveArtifact('get', result, 'public');
        return result;
    }

    async setFavoriteMerchant(payload = {}) {
        const result = await super.post('SetFavoriteMerchant', payload);
        this.saveArtifact('setFavoriteMerchant', result, payload?.MerchantId || 'public');
        return result;
    }
}

export default new PublicMerchantController();
