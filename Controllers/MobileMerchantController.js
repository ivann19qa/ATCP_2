import BaseController from './BaseController.js';

export class MobileMerchantController extends BaseController {

    static CONTROLLER_NAME = 'MobileMerchant';

    constructor() {
        super();
    }

    /**
     * Retrieves the mobile merchants table with filtering and pagination (POST /MobileMerchant/Get).
     * @param {object} payload - Object containing pagination, filtering parameters, and Token.
     * @returns {object} API response with the table data.
     */
    async get(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Token is required.');
        }

        const result = await this.post('Get', payload);
        this.saveArtifact('getMobileMerchants', result, 'table');
        return result;
    }

    /**
     * Adds merchants to the mobile application for the current user (POST /MobileMerchant/Add).
     * @param {object} payload - Object with MerchantIds (array), PinCode, and Token.
     * @returns {object} API response.
     */
    async add(payload) {
        if (!payload || !payload.MerchantIds || !payload.PinCode || !payload.Token) {
            throw new Error('MerchantIds (array), PinCode, and Token are required.');
        }

        const result = await this.post('Add', payload);
        this.saveArtifact('addMobileMerchants', result, 'addition');
        return result;
    }

    /**
     * Returns a list of available merchants that can be added (POST /MobileMerchant/AvailableMerchants).
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async availableMerchants(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Token is required.');
        }

        const result = await this.post('AvailableMerchants', payload);
        this.saveArtifact('getAvailableMerchants', result, 'list');
        return result;
    }

    /**
     * Sets a new default mobile merchant for the user (POST /MobileMerchant/SetDefault).
     * @param {object} payload - Object with NewDefaultMobileMerchant (Id) and Token.
     * @returns {object} API response.
     */
    async setDefault(payload) {
        if (!payload || payload.NewDefaultMobileMerchant === undefined || !payload.Token) {
            throw new Error('NewDefaultMobileMerchant Id and Token are required.');
        }

        const result = await this.post('SetDefault', payload);
        this.saveArtifact('setDefaultMerchant', result, payload.NewDefaultMobileMerchant);
        return result;
    }
}

export default new MobileMerchantController();