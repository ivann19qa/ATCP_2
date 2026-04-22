import AbstractPublicApiController from './AbstractPublicApiController.js';

class PublicTransactionController extends AbstractPublicApiController {
    static CONTROLLER_NAME = 'Transaction';
    static CONTROLLER_ALIAS = 'PublicTransaction';

    async list(payload = {}) {
        const result = await super.post('List', payload);
        this.saveArtifact('list', result, 'public');
        return result;
    }

    async queuedTotalCount(payload = {}) {
        const result = await super.post('QueuedTotalCount', payload);
        this.saveArtifact('queuedTotalCount', result, 'public');
        return result;
    }

    async safetyWithdraw(payload = {}) {
        const result = await super.post('SafetyWithdraw', payload);
        this.saveArtifact('safetyWithdraw', result, payload?.Address || 'public');
        return result;
    }

    async withdraw(payload = {}) {
        const result = await super.post('Withdraw', payload);
        this.saveArtifact('withdraw', result, payload?.Address || 'public');
        return result;
    }
}

export default new PublicTransactionController();
