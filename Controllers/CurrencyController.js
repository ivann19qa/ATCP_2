import BaseController from './BaseController.js';

class CurrencyController extends BaseController {

    static CONTROLLER_NAME = 'Cryptocurrency';

    constructor() {
        super();
    }

    /**
     * Retrieves the list of cryptocurrencies (POST /Cryptocurrency/Get)
     * @param {object} payload - Object with filters (if necessary) and Token.
     * @returns {object} API response.
     */
    async get(payload) {
        // Token check is omitted as BaseController likely handles it, 
        // but fields for filtering might need checking here if they are mandatory.
        const result = await this.post('Get', payload);
        this.saveArtifact('get', result, 'list');
        return result;
    }

    /**
     * Retrieves available commissions (POST /Cryptocurrency/GetAvailableCommissions)
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async getAvailableCommissions(payload) {
        const result = await this.post('GetAvailableCommissions', payload);
        this.saveArtifact('getAvailableCommissions', result, 'commissions');
        return result;
    }

    /**
     * Retrieves the list of supported blockchains (POST /Cryptocurrency/GetBlockchains)
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async getBlockchains(payload) {
        const result = await this.post('GetBlockchains', payload);
        this.saveArtifact('getBlockchains', result, 'blockchains');
        return result;
    }

    /**
     * Retrieves available currencies for payments (POST /Cryptocurrency/GetPaymentCurrencies)
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async getPaymentCurrencies(payload) {
        const result = await this.post('GetPaymentCurrencies', payload);
        this.saveArtifact('getPaymentCurrencies', result, 'paymentCurrencies');
        return result;
    }

    /**
     * Retrieves cryptocurrency quotes (GET /Cryptocurrency/GetQuotes)
     * This route does not accept POST — the GET method is used.
     * @param {object} [payload] - Optional object with parameters.
     * @returns {object} API response with a list of quotes.
     */
    async getQuotes(payload) {
        const result = await this.get('GetQuotes', payload);
        this.saveArtifact('getQuotes', result, 'quotes');
        return result;
    }
    
    /**
     * Retrieves commission settings (POST /Cryptocurrency/GetCommissionsSettings)
     * Retrieves a list of commission settings, optionally filtered by an array of Currencies.
     * @param {object} payload - Object with Currencies (array of strings) and Token.
     * @returns {object} API response.
     */
    async getCommissionsSettings(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('GetCommissionsSettings', payload);
        this.saveArtifact('getCommissionsSettings', result, 'settings');
        return result;
    }
}

export default new CurrencyController();