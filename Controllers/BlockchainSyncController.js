import BaseController from './BaseController.js';

export class BlockchainSyncController extends BaseController {

    static CONTROLLER_NAME = 'BlockchainSync';

    constructor() {
        super();
    }

    /**
     * Starts synchronization (POST /BlockchainSync/Start).
     * @param {object} payload - Object with SyncBy, MerchantId, Address, CurrencyId, and Token.
     * @returns {object} API response with SyncId.
     */
    async start(payload) {
        if (!payload?.SyncBy || !payload?.Token) {
            throw new Error('SyncBy and Token are required.');
        }

        const result = await this.post('Start', payload);
        this.saveArtifact('startBlockchainSync', result, result?.SyncId || 'sync');
        return result;
    }

    /**
     * Stops synchronization (POST /BlockchainSync/Stop).
     * @param {object} payload - Object with SyncId and Token.
     * @returns {object} API response with the stopping status.
     */
    async stop(payload) {
        if (!payload?.SyncId || !payload?.Token) {
            throw new Error('SyncId and Token are required.');
        }

        const result = await this.post('Stop', payload);
        this.saveArtifact('stopBlockchainSync', result, payload.SyncId);
        return result;
    }

    /**
     * Stops a list of synchronizations (POST /BlockchainSync/StopList).
     * @param {object} payload - Object with SyncIds[] and Token.
     * @returns {object} API response with stopping results.
     */
    async stopList(payload) {
        if (!payload?.SyncIds || !payload?.Token) {
            throw new Error('SyncIds and Token are required.');
        }

        const result = await this.post('StopList', payload);
        this.saveArtifact('stopListBlockchainSync', result, 'stopList');
        return result;
    }

    /**
     * Raises synchronizations to high priority (POST /BlockchainSync/OnTopList).
     * @param {object} payload - Object with SyncIds[], PinCode, and Token.
     * @returns {object} API response with the raising results.
     */
    async onTopList(payload) {
        if (!payload?.SyncIds || !payload?.PinCode || !payload?.Token) {
            throw new Error('SyncIds, PinCode, and Token are required.');
        }

        const result = await this.post('OnTopList', payload);
        this.saveArtifact('onTopListBlockchainSync', result, 'onTop');
        return result;
    }

    /**
     * Retrieves synchronization history (POST /BlockchainSync/History).
     * @param {object} payload - Object with Page, Count, Search, SortField, SortDirection, Filters, and Token.
     * @returns {object} API response with synchronization history.
     */
    async history(payload) {
        if (!payload?.Token) {
            throw new Error('Token is required.');
        }

        const result = await this.post('History', payload);
        this.saveArtifact('historyBlockchainSync', result, `page_${payload?.Page || 1}`);
        return result;
    }
}

export default new BlockchainSyncController();