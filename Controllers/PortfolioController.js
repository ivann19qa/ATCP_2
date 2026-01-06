import BaseController from './BaseController.js';

export class PortfolioController extends BaseController {

    static CONTROLLER_NAME = 'Portfolio';

    constructor() { 
        super();
    }

    /**
     * Retrieves the portfolio summary information (dashboard) (POST /Portfolio/Get).
     * @param {object} payload - Object with Token.
     * @returns {object} API response with portfolio cards.
     */
    async get(payload) {
        if (!payload || !payload.Token) {
             throw new Error('Payload with Token field is required.');
        }

        const result = await this.post('Get', payload); 

        this.saveArtifact('getPortfolio', result, 'dashboard');

        return result;
    }
    
    /**
     * Retrieves a list of unchecked addresses (POST /Portfolio/GetUncheckedAddresses).
     * @param {object} payload - Object with CurrencyId and Token.
     * @returns {object} API response with a list of addresses.
     */
    async getUncheckedAddresses(payload) {
        if (!payload || !payload.CurrencyId || !payload.Token) {
            throw new Error('Payload must contain CurrencyId and Token.');
        }

        const result = await this.post('GetUncheckedAddresses', payload);
        
        const artifactId = `currency_${payload.CurrencyId}_unchecked`;
        this.saveArtifact('getUncheckedAddresses', result, artifactId);

        return result;
    }

    /**
     * Retrieves a list of outdated addresses (POST /Portfolio/GetOutdatedAddresses).
     * @param {object} payload - Object with CurrencyId and Token.
     * @returns {object} API response with a list of addresses.
     */
    async getOutdatedAddresses(payload) {
        if (!payload || !payload.CurrencyId || !payload.Token) {
            throw new Error('Payload must contain CurrencyId and Token.');
        }

        const result = await this.post('GetOutdatedAddresses', payload);

        const artifactId = `currency_${payload.CurrencyId}_outdated`;
        this.saveArtifact('getOutdatedAddresses', result, artifactId);

        return result;
    }

    /**
     * Get all portfolio outdated and unchecked addresses
     */
    async getAllRequiredAmlAddresses(payload = {}, token = null) {
        const result = await this.post('GetAllRequiredAmlAddresses', payload, token);
        this.saveArtifact('getAllRequiredAmlAddresses', result, 'auto');
        return result;
    }
}

export default new PortfolioController();