import BaseController from './BaseController.js';

export class MerchantController extends BaseController {

    static CONTROLLER_NAME = 'Merchant';

    constructor() { 
        super();
    }

    /**
     * Creates a new Merchant (POST /Merchant/Create).
     * @param {object} payload - Object with Merchant data.
     * @returns {object} API response.
     */
    async create(payload = {}) {
        if (!payload || !payload.Token) {
            throw new Error('Payload or the Token field in Payload is required.');
        }

        const result = await this.post('Create', payload); 

        const artifactId = result?.Merchant?.Id || 'result';
        this.saveArtifact('create', result, artifactId);

        return result;
    }
    
    /**
     * Deletes a Merchant (POST /Merchant/DeleteMerchant).
     * @param {object} payload - Object with Merchant Id, PinCode, and Token.
     * @returns {object} API response.
     */
    async delete(payload) {
        if (!payload?.Id) throw new Error('Merchant Id is required for deletion.');
        const result = await this.post('DeleteMerchant', payload);
        const artifactId = payload.Id || 'result';
        this.saveArtifact('delete', result, artifactId);
        return result;
    }
    
    /**
     * Sets the archive status for a single Merchant (POST /Merchant/SetMerchantArchiveStatus).
     * @param {object} payload - Object with Id, IsArchive, PinCode, and Token.
     * @returns {object} API response.
     */
    async setArchiveStatus(payload) {
        if (!payload || !payload.Id || typeof payload.IsArchive !== 'boolean') {
            throw new Error('Payload must contain Id and IsArchive (boolean).');
        }
        
        const result = await this.post('SetMerchantArchiveStatus', payload);

        const archiveStatus = payload.IsArchive ? 'archive' : 'unarchive';
        const artifactId = payload.Id || 'result';
        this.saveArtifact(archiveStatus, result, artifactId);

        return result;
    }

    // --- ИСПРАВЛЕННАЯ ФУНКЦИЯ getMerchant (УНИВЕРСАЛЬНАЯ) ---
    /**
     * Retrieves a Merchant by ID (POST /Merchant/GetMerchant).
     * @param {string|number|object} firstArgument - ID мерчанта (строка/число) ИЛИ объект {Id: "2"} (payload).
     * @returns {object} API response.
     */
    async getMerchant(firstArgument) {
        let finalPayload = {};
        let finalId;
        
        // 1. Если пришел плоский ID (из YAML: args: ["2"])
        if (typeof firstArgument === 'string' || typeof firstArgument === 'number') {
            finalId = firstArgument;
            finalPayload.Id = finalId;
        } 
        // 2. Если пришел объект (args: {payload: {Id: "2"}} или args: {Id: "2"})
        else if (typeof firstArgument === 'object' && firstArgument !== null) {
            finalId = firstArgument.Id || firstArgument.payload?.Id;
            finalPayload = firstArgument.payload || firstArgument;
            finalPayload.Id = finalId;
        }

        if (!finalId) throw new Error('Merchant ID is required in payload. (Final Check)');
        
        // Передаем плоский объект. BaseController добавит Token/PinCode.
        const result = await this.post('GetMerchant', finalPayload);

        const artifactId = result?.Merchant?.Id || finalId || 'result';
        this.saveArtifact('getMerchant', result, artifactId);

        return result;
    }
    // --- КОНЕЦ ИСПРАВЛЕННОЙ ФУНКЦИИ ---

    /**
     * Validates data for bulk Merchant creation (POST /Merchant/BulkCreateMerchantPrepare).
     * @param {object} payload - Object with Merchants (array) and Token.
     * @returns {object} API response with validation results.
     */
    async bulkCreateMerchantPrepare(payload) {
        if (!payload?.Merchants) throw new Error('Merchants (array) are required.');
        const result = await this.post('BulkCreateMerchantPrepare', payload);
        this.saveArtifact('bulkCreatePrepare', result, 'list');
        return result;
    }

    /**
     * Creates Merchants using the Id of a prepared BulkCreate operation (POST /Merchant/BulkCreateMerchant).
     * @param {object} payload - Object with Id, PinCode, and Token.
     * @returns {object} API response.
     */
    async bulkCreateMerchant(payload) {
        if (!payload?.Id) throw new Error('Prepared operation Id is required.');
        const result = await this.post('BulkCreateMerchant', payload);
        this.saveArtifact('bulkCreate', result, payload.Id);
        return result;
    }
    
    /**
     * Sets a Merchant as favorite/non-favorite (POST /Merchant/SetFavoriteMerchant).
     * @param {object} payload - Object with MerchantId, IsFavorite, and Token.
     * @returns {object} API response.
     */
    async setFavoriteMerchant(payload) {
        if (!payload?.MerchantId || typeof payload.IsFavorite !== 'boolean') {
            throw new Error('MerchantId and IsFavorite (boolean) are required.');
        }
        const result = await this.post('SetFavoriteMerchant', payload);
        this.saveArtifact('setFavorite', result, payload.MerchantId);
        return result;
    }

    /**
     * Retrieves Merchants based on a given filter (POST /Merchant/Get).
     * @param {object} payload - Object with filtering, pagination parameters, and Token.
     * @returns {object} API response with a list of Merchants.
     */
    async get(payload) {
        const result = await this.post('Get', payload);
        this.saveArtifact('getListFiltered', result, 'filtered');
        return result;
    }

    /**
     * Retrieves a list of the current admin's Merchants (POST /Merchant/List).
     * @param {object} payload - Object with IsArchive and Token.
     * @returns {object} API response with a list of Merchants.
     */
    async list(payload) {
        const result = await this.post('List', payload);
        this.saveArtifact('list', result, 'all');
        return result;
    }

    /**
     * Retrieves the address count for specified Merchants (POST /Merchant/GetAddressCountByMerchant).
     * @param {object} payload - Object with MerchantIds (array), QuarantineFilter, and Token.
     * @returns {object} API response.
     */
    async getAddressCountByMerchant(payload) {
        if (!payload?.MerchantIds || payload.MerchantIds.length === 0) {
            throw new Error('MerchantIds (array) are required.');
        }
        const result = await this.post('GetAddressCountByMerchant', payload);
        this.saveArtifact('getAddressCount', result, 'count');
        return result;
    }

    /**
     * Retrieves the total balance for a group of Merchants (POST /Merchant/GetBalance).
     * @param {object} payload - Object with MerchantchIds (array), QuarantineFilter, IsArchive, and Token.
     * @returns {object} API response with balances grouped by currencies.
     */
    async getBalance(payload) {
        if (!payload?.MerchantchIds || payload.MerchantchIds.length === 0) {
            throw new Error('MerchantchIds (array) are required.');
        }
        const result = await this.post('GetBalance', payload);
        this.saveArtifact('getBalance', result, 'total');
        return result;
    }

    /**
     * Retrieves the balance grouped by currency for a single Merchant (POST /Merchant/GetBalanceGroupByCurrency).
     * @param {object} payload - Object with MerchantId, QuarantineFilter, and Token.
     * @returns {object} API response with balances grouped by currencies.
     */
    async getBalanceGroupByCurrency(payload) {
        if (!payload?.MerchantId) throw new Error('MerchantId is required.');
        const result = await this.post('GetBalanceGroupByCurrency', payload);
        this.saveArtifact('getBalanceByCurrency', result, payload.MerchantId);
        return result;
    }

    /**
     * Edits Merchant details (POST /Merchant/EditMerchant).
     * @param {object} payload - Object with Merchant Id and new data.
     * @returns {object} API response.
     */
    async editMerchant(payload) {
        if (!payload?.Id) throw new Error('Merchant Id is required for editing.');
        const result = await this.post('EditMerchant', payload);
        this.saveArtifact('editMerchant', result, payload.Id);
        return result;
    }
    
    /**
     * Retrieves Merchants' balances for the user with filtering (POST /Merchant/GetBalanceByMerchants).
     * @param {object} payload - Object with filters, pagination parameters, and Token.
     * @returns {object} API response with balances per Merchant.
     */
    async getBalanceByMerchants(payload) {
        const result = await this.post('GetBalanceByMerchants', payload);
        this.saveArtifact('getBalanceByMerchants', result, 'user');
        return result;
    }

    /**
     * Sets the archive status for a list of Merchants (POST /Merchant/SetMerchantsArchiveStatus).
     * @param {object} payload - Object with Merchants (array), PinCode, and Token.
     * @returns {object} API response.
     */
    async setMerchantsArchiveStatus(payload) {
        if (!payload?.Merchants) throw new Error('Merchants (array) are required.');
        const result = await this.post('SetMerchantsArchiveStatus', payload);
        this.saveArtifact('setMerchantsArchiveStatus', result, 'bulk');
        return result;
    }

    /**
     * Retrieves a Merchant report (POST /Merchant/GetMerchantsReport).
     * @param {object} payload - Object with filtering parameters and Token.
     * @returns {object} API response (presumably a file or a link to it).
     */
    async getMerchantsReport(payload) {
        const result = await this.post('GetMerchantsReport', payload);
        this.saveArtifact('getMerchantsReport', result, 'report');
        return result;
    }

    /**
     * Retrieves a list of recent bulk operations (POST /Merchant/BulkCreateMerchantRecentList).
     * @param {object} payload - Object with Token.
     * @returns {object} API response with a list of recent operations.
     */
    async bulkCreateMerchantRecentList(payload) {
        const result = await this.post('BulkCreateMerchantRecentList', payload);
        this.saveArtifact('bulkCreateRecentList', result, 'list');
        return result;
    }

    /**
     * Retrieves the log of the last bulk operation (POST /Merchant/BulkCreateMerchantRecentLog).
     * @param {object} payload - Object with RecentName and Token.
     * @returns {object} API response (presumably a string log).
     */
    async bulkCreateMerchantRecentLog(payload) {
        if (!payload?.RecentName) throw new Error('RecentName is required.');
        const result = await this.post('BulkCreateMerchantRecentLog', payload);
        this.saveArtifact('bulkCreateRecentLog', result, payload.RecentName);
        return result;
    }
}

export default new MerchantController();