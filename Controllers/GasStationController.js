import BaseController from './BaseController.js';

class GasStationController extends BaseController {

    static CONTROLLER_NAME = 'GasStation';

    constructor() { 
        super();
    }

    /**
     * Creates a new GasStation (POST /GasStation/Create).
     * @param {object} payload - Object with Name, MerchantId, and other parameters.
     * @returns {object} API response.
     */
    async create(payload = {}) {
        if (!payload?.Name) throw new Error('Name is required');
        if (!payload?.MerchantId && !payload?.MerchantIds) throw new Error('MerchantId or MerchantIds are required');
        if (!payload?.Token) throw new Error('Token is required');

        const result = await this.post('Create', payload);
        this.saveArtifact('create', result, result?.GasStationId ?? 'result');
        return result;
    }

    /**
     * Deletes a GasStation (POST /GasStation/Delete).
     * @param {object} payload - Object with Id and Token.
     * @returns {object} API response.
     */
    async delete(payload) {
        if (!payload?.Id) throw new Error('GasStation Id is required');
        if (!payload?.Token) throw new Error('Token is required');
        
        const result = await this.post('Delete', payload);
        this.saveArtifact('delete', result, payload.Id);
        return result;
    }

    /**
     * Retrieves a list of GasStations (POST /GasStation/List).
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async list(payload) {
        if (!payload?.Token) throw new Error('Token is required');
        
        const result = await this.post('List', payload);
        this.saveArtifact('list', result, 'list');
        return result;
    }

    /**
     * Edits a GasStation (POST /GasStation/Edit).
     * @param {object} payload - Object with Id, Name, and Token.
     * @returns {object} API response.
     */
    async edit(payload) {
        if (!payload?.Id) throw new Error('GasStation Id is required.');
        const result = await this.post('Edit', payload);
        this.saveArtifact('edit', result, payload.Id);
        return result;
    }
    
    /**
     * Activates/Deactivates a GasStation (POST /GasStation/Activation).
     * @param {object} payload - Object with Id and IsActive (boolean).
     * @returns {object} API response.
     */
    async activation(payload) {
        if (!payload?.Id || typeof payload.IsActive !== 'boolean') {
            throw new Error('Id and IsActive (boolean) are required.');
        }
        const result = await this.post('Activation', payload);
        this.saveArtifact('activation', result, payload.Id);
        return result;
    }
    
    /**
     * Retrieves a list of GasStations with filtering and pagination (POST /GasStation/Get).
     * @param {object} payload - Object with filtering, pagination parameters, and Token.
     * @returns {object} API response.
     */
    async get(payload) {
        const result = await this.post('Get', payload);
        this.saveArtifact('getListFiltered', result, 'filtered');
        return result;
    }

    /**
     * Retrieves a list of GasStations grouped by Merchant (POST /GasStation/GetGasStationsByMerchant).
     * @param {object} payload - Object with filtering, pagination parameters, and Token.
     * @returns {object} API response.
     */
    async getGasStationsByMerchant(payload) {
        const result = await this.post('GetGasStationsByMerchant', payload);
        this.saveArtifact('getListByMerchant', result, 'grouped');
        return result;
    }
    
    /**
     * Retrieves a list of GasStations grouped by currency (POST /GasStation/GetGasStationsByCurrency).
     * @param {object} payload - Object with CurrencyId, Search, and Token.
     * @returns {object} API response.
     */
    async getGasStationsByCurrency(payload) {
        if (!payload?.CurrencyId) throw new Error('CurrencyId is required.');
        const result = await this.post('GetGasStationsByCurrency', payload);
        this.saveArtifact('getListByCurrency', result, payload.CurrencyId);
        return result;
    }
    
    /**
     * Retrieves a list of GasStation addresses for a Merchant and Currency (POST /GasStation/GasStationAddresses).
     * @param {object} payload - Object with MerchantId, Currency, and Token.
     * @returns {object} API response.
     */
    async getGasStationAddresses(payload) {
        if (!payload?.MerchantId || !payload?.Currency) {
            throw new Error('MerchantId and Currency are required.');
        }
        const result = await this.post('GasStationAddresses', payload);
        this.saveArtifact('getAddresses', result, `${payload.MerchantId}_${payload.Currency}`);
        return result;
    }

    /**
     * Retrieves a report on GasStation operations (POST /GasStation/OperationReport).
     * @param {object} payload - Object with filtering, pagination parameters, and Token.
     * @returns {object} API response.
     */
    async getOperationReport(payload) {
        const result = await this.post('OperationReport', payload);
        this.saveArtifact('operationReport', result, 'report');
        return result;
    }

    /**
     * Retrieves minimum GasStation balances (POST /GasStation/GetMinBalances).
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async getMinBalances(payload) {
        const result = await this.post('GetMinBalances', payload);
        this.saveArtifact('getMinBalances', result, 'limits');
        return result;
    }

    /**
     * Sets minimum GasStation balances (POST /GasStation/SetMinBalances).
     * @param {object} payload - Object with MinBalances (array) and Token.
     * @returns {object} API response.
     */
    async setMinBalances(payload) {
        if (!payload?.MinBalances) throw new Error('MinBalances (array) is required.');
        const result = await this.post('SetMinBalances', payload);
        this.saveArtifact('setMinBalances', result, 'limits');
        return result;
    }

    /**
     * Retrieves linked address and commission limits (POST /GasStation/GetLinkedOperationLimits).
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async getLinkedOperationLimits(payload) {
        const result = await this.post('GetLinkedOperationLimits', payload);
        this.saveArtifact('getLinkedLimits', result, 'limits');
        return result;
    }

    /**
     * Sets linked address and commission limits (POST /GasStation/SetLinkedOperationLimits).
     * @param {object} payload - Object with LinkedOperationLimits (array) and Token.
     * @returns {object} API response.
     */
    async setLinkedOperationLimits(payload) {
        if (!payload?.LinkedOperationLimits) throw new Error('LinkedOperationLimits (array) is required.');
        const result = await this.post('SetLinkedOperationLimits', payload);
        this.saveArtifact('setLinkedLimits', result, 'limits');
        return result;
    }
    
    /**
     * Exports GasStations to a file (POST /GasStation/GasStationsExport).
     * @param {object} payload - Object with date filters, CurrencyIds, and Token.
     * @returns {object} API response.
     */
    async gasStationsExport(payload) {
        const result = await this.post('GasStationsExport', payload);
        this.saveArtifact('export', result, 'file');
        return result;
    }
    
    /**
     * Prepares data for GasAdviser (POST /GasStation/GasAdviserPrepare).
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async gasAdviserPrepare(payload) {
        const result = await this.post('GasAdviserPrepare', payload);
        this.saveArtifact('adviserPrepare', result, 'statistic');
        return result;
    }

    /**
     * Confirms a GasAdviser operation (POST /GasStation/GasAdviserConfirm).
     * @param {object} payload - Object with StatisticId, PinCode, and Token.
     * @returns {object} API response.
     */
    async gasAdviserConfirm(payload) {
        if (!payload?.StatisticId) throw new Error('StatisticId is required.');
        const result = await this.post('GasAdviserConfirm', payload);
        this.saveArtifact('adviserConfirm', result, payload.StatisticId);
        return result;
    }

    /**
     * Retrieves a report on GasAdviser statistics (POST /GasStation/GetGasAdviserStatisticReport).
     * @param {object} payload - Object with StatisticId and Token.
     * @returns {object} API response.
     */
    async getGasAdviserStatisticReport(payload) {
        if (!payload?.StatisticId) throw new Error('StatisticId is required.');
        const result = await this.post('GetGasAdviserStatisticReport', payload);
        this.saveArtifact('adviserReport', result, payload.StatisticId);
        return result;
    }
}

export default new GasStationController();