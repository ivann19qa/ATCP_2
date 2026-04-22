import AbstractPublicApiController from './AbstractPublicApiController.js';

class PublicAddressController extends AbstractPublicApiController {
    static CONTROLLER_NAME = 'Address';
    static CONTROLLER_ALIAS = 'PublicAddress';

    // Комментарий: используем public endpoints без пользовательской сессии.
    async checkAddressesRestricted(payload = {}) {
        const result = await super.post('CheckAddressesRestricted', payload);
        this.saveArtifact('checkAddressesRestricted', result, 'public');
        return result;
    }

    async edit(payload = {}) {
        const result = await super.post('Edit', payload);
        this.saveArtifact('edit', result, payload?.Address || 'public');
        return result;
    }

    async get(payload = {}) {
        const result = await super.post('Get', payload);
        this.saveArtifact('get', result, payload?.Address || 'public');
        return result;
    }

    async getAddress(payload = {}) {
        const result = await super.post('GetAddress', payload);
        this.saveArtifact('getAddress', result, payload?.Address || payload?.ExternalId || 'public');
        return result;
    }

    async getAddresses(payload = {}) {
        const result = await super.post('GetAddresses', payload);
        this.saveArtifact('getAddresses', result, 'public');
        return result;
    }
}

export default new PublicAddressController();
