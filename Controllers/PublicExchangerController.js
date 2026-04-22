import AbstractPublicApiController from './AbstractPublicApiController.js';

class PublicExchangerController extends AbstractPublicApiController {
    static CONTROLLER_NAME = 'Exchanger';
    static CONTROLLER_ALIAS = 'PublicExchanger';

    async calc(payload = {}) {
        const result = await super.post('Calc', payload);
        this.saveArtifact('calc', result, 'public');
        return result;
    }

    async exchange(payload = {}) {
        const result = await super.post('Exchange', payload);
        this.saveArtifact('exchange', result, payload?.InvoiceId || payload?.Id || 'public');
        return result;
    }

    async feeAndTerms(payload = {}) {
        const result = await super.post('FeeAndTerms', payload);
        this.saveArtifact('feeAndTerms', result, 'public');
        return result;
    }

    async list(payload = {}) {
        const result = await super.post('List', payload);
        this.saveArtifact('list', result, 'public');
        return result;
    }
}

export default new PublicExchangerController();
