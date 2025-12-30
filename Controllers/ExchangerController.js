import BaseController from './BaseController.js';

export class ExchangerController extends BaseController {

    static CONTROLLER_NAME = 'Exchanger';

    constructor() {
        super();
    }

    /**
     * Cancels prepared transactions and frees reserved balances (POST /Exchanger/CancelExchangePrepare).
     * @param {object} payload - Object with ExchangePreparedIds (array) and Token.
     * @returns {object} API response.
     */
    async cancelExchangePrepare(payload) {
        if (!payload?.ExchangePreparedIds || payload.ExchangePreparedIds.length === 0) {
            throw new Error('ExchangePreparedIds (array) is required.');
        }
        const result = await this.post('CancelExchangePrepare', payload);
        this.saveArtifact('cancelExchangePrepare', result, 'ids');
        return result;
    }

    /**
     * "Lite" exchange calculation (POST /Exchanger/ExchangeCalcLite).
     * Recommended method for calculation.
     * @param {object} payload - Object with MerchantIds, Addresses, DestinationAddress, DestinationCurrency, SourceCurrency, Amount, WithdrawalStrategy, and Token.
     * @returns {object} API response with TotalAvailableAmount and Rates.
     */
    async exchangeCalcLite(payload) {
        if (!payload?.SourceCurrency || !payload.DestinationCurrency || typeof payload.Amount === 'undefined') {
            throw new Error('SourceCurrency, DestinationCurrency, and Amount are required.');
        }
        const result = await this.post('ExchangeCalcLite', payload);
        const artifactId = `${payload.SourceCurrency}_${payload.DestinationCurrency}`;
        this.saveArtifact('exchangeCalcLite', result, artifactId);
        return result;
    }

    /**
     * Prepares an exchange with balance reservation (POST /Exchanger/ExchangePrepare).
     * @param {object} payload - Object with CommissionType, DestinationAddress, Comment, FilesId, ProviderName, and Calc parameters.
     * @returns {object} API response with WithdrawalId and ExchangeRateInfo.
     */
    async exchangePrepare(payload) {
        if (!payload?.DestinationAddress || !payload.SourceCurrency || !payload.DestinationCurrency || typeof payload.Amount === 'undefined') {
            throw new Error('DestinationAddress, SourceCurrency, DestinationCurrency, and Amount are required.');
        }
        const result = await this.post('ExchangePrepare', payload);
        const artifactId = result?.WithdrawalId || 'result';
        this.saveArtifact('exchangePrepare', result, artifactId);
        return result;
    }

    /**
     * Confirms a prepared exchange (POST /Exchanger/ExchangeConfirm).
     * @param {object} payload - Object with prepared operation Id, SendMode, PinCode, and Token.
     * @returns {object} API response.
     */
    async exchangeConfirm(payload) {
        if (!payload?.Id) {
            throw new Error('Prepared operation Id is required.');
        }
        // BaseController will add PinCode if it's missing.
        const result = await this.post('ExchangeConfirm', payload);
        this.saveArtifact('exchangeConfirm', result, payload.Id);
        return result;
    }

    /**
     * Retrieves exchange fees and terms (POST /Exchanger/GetFeesAndTerms).
     * @param {object} payload - Object with Token.
     * @returns {object} API response with Terms, Exchanges, and AmlCriterias.
     */
    async getFeesAndTerms(payload = {}) {
        // Token is checked and added in BaseController
        const result = await this.post('GetFeesAndTerms', payload);
        this.saveArtifact('getFeesAndTerms', result, 'all');
        return result;
    }

    /**
     * Returns available exchange providers (POST /Exchanger/GetProviders).
     * @param {object} payload - Object with Token.
     * @returns {object} API response with a list of Providers.
     */
    async getProviders(payload = {}) {
        const result = await this.post('GetProviders', payload);
        this.saveArtifact('getProviders', result, 'list');
        return result;
    }

    /**
     * Retrieves exchange steps with filtering and pagination (POST /Exchanger/GetSteps).
     * @param {object} payload - Object with filters, pagination, and Token.
     * @returns {object} API response with a list of Steps.
     */
    async getSteps(payload = {}) {
        const result = await this.post('GetSteps', payload);
        this.saveArtifact('getSteps', result, 'filtered');
        return result;
    }

    /**
     * Retrieves an exchange steps report (POST /Exchanger/GetStepsReport).
     * @param {object} payload - Object with filtering parameters and Token.
     * @returns {object} API response (presumably a file or a link to it).
     */
    async getStepsReport(payload = {}) {
        const result = await this.post('GetStepsReport', payload);
        this.saveArtifact('getStepsReport', result, 'report');
        return result;
    }

    /**
     * Creates an automatic exchange rule (POST /Exchanger/CreateAutoExchange).
     * @param {object} payload - Object with auto-exchange data, PinCode, and Token.
     * @returns {object} API response with the Id of the created rule.
     */
    async createAutoExchange(payload) {
        if (!payload?.SourceCurrency || !payload.ReceiveCurrency) {
            throw new Error('SourceCurrency and ReceiveCurrency are required.');
        }
        const result = await this.post('CreateAutoExchange', payload);
        const artifactId = result?.Id || 'result';
        this.saveArtifact('createAutoExchange', result, artifactId);
        return result;
    }

    /**
     * Edits an automatic exchange rule (POST /Exchanger/EditAutoExchange).
     * @param {object} payload - Object with Id and new data.
     * @returns {object} API response.
     */
    async editAutoExchange(payload) {
        if (!payload?.Id) {
            throw new Error('Auto-exchange rule Id is required for editing.');
        }
        const result = await this.post('EditAutoExchange', payload);
        this.saveArtifact('editAutoExchange', result, payload.Id);
        return result;
    }

    /**
     * Retrieves automatic exchange rules by Id (POST /Exchanger/GetAutoExchange).
     * @param {object} payload - Object with Id and Token.
     * @returns {object} API response with AutoExchanges.
     */
    async getAutoExchange(payload) {
        if (!payload?.Id) {
            throw new Error('Auto-exchange rule Id is required.');
        }
        const result = await this.post('GetAutoExchange', payload);
        this.saveArtifact('getAutoExchange', result, payload.Id);
        return result;
    }

    /**
     * Retrieves a list of automatic exchange rules with pagination (POST /Exchanger/GetAutoExchanges).
     * @param {object} payload - Object with filters, pagination, and Token.
     * @returns {object} API response with a list of AutoExchanges.
     */
    async getAutoExchanges(payload = {}) {
        const result = await this.post('GetAutoExchanges', payload);
        this.saveArtifact('getAutoExchanges', result, 'filtered');
        return result;
    }

    /**
     * Deletes an automatic exchange rule (POST /Exchanger/DeleteAutoExchange).
     * @param {object} payload - Object with Id, PinCode, and Token.
     * @returns {object} API response.
     */
    async deleteAutoExchange(payload) {
        if (!payload?.Id) {
            throw new Error('Auto-exchange rule Id is required for deletion.');
        }
        const result = await this.post('DeleteAutoExchange', payload);
        this.saveArtifact('deleteAutoExchange', result, payload.Id);
        return result;
    }

    /**
     * Retrieves an auto-swap report (POST /Exchanger/GetAutoSwapReport).
     * @param {object} payload - Object with filtering parameters and Token.
     * @returns {object} API response (presumably a file or a link to it).
     */
    async getAutoSwapReport(payload = {}) {
        const result = await this.post('GetAutoSwapReport', payload);
        this.saveArtifact('getAutoSwapReport', result, 'report');
        return result;
    }

    // --- Methods that should not be used (according to Swagger) ---

    /**
     * (DO NOT USE - See ExchangeCalcLite) Performs exchange calculation.
     * @returns {Promise<object>}
     */
    async exchangeCalc(payload) {
        console.warn("[ExchangerController] DON'T USE 'exchangeCalc', use 'exchangeCalcLite' instead.");
        return this.post('ExchangeCalc', payload);
    }
    
    /**
     * (DO NOT USE - See ExchangeCalcLite) Retrieves the exchange rate.
     * @returns {Promise<object>}
     */
    async getExchangeRate(payload) {
        console.warn("[ExchangerController] DON'T USE 'getExchangeRate', use 'exchangeCalcLite' instead.");
        return this.post('GetExchangeRate', payload);
    }
    
    /**
     * (DO NOT USE - See Addresses/GetUnspentAddresses) Retrieves the list of addresses for exchange.
     * @returns {Promise<object>}
     */
    async exchangeAddresses(payload) {
        console.warn("[ExchangerController] DON'T USE 'exchangeAddresses', use 'Addresses/GetUnspentAddresses' instead.");
        return this.post('ExchangeAddresses', payload);
    }
    
    /**
     * (INCOMPLETE SWAGGER) Retrieves exchange fees.
     * @returns {Promise<object>}
     */
    async getFees(payload) {
        console.warn("[ExchangerController] Swagger не предоставил схему для 'GetFees'. Возвращается прямой вызов.");
        return this.post('GetFees', payload);
    }
    
    /**
     * (INCOMPLETE SWAGGER) Retrieves exchange history.
     * @returns {Promise<object>}
     */
    async getHistory(payload) {
        console.warn("[ExchangerController] Swagger не предоставил схему для 'GetHistory'. Возвращается прямой вызов.");
        return this.post('GetHistory', payload);
    }
    
    /**
     * (INCOMPLETE SWAGGER) Retrieves exchange history report.
     * @returns {Promise<object>}
     */
    async getHistoryReport(payload) {
        console.warn("[ExchangerController] Swagger не предоставил схему для 'GetHistoryReport'. Возвращается прямой вызов.");
        return this.post('GetHistoryReport', payload);
    }
}

export default new ExchangerController();