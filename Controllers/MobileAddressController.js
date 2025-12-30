import BaseController from './BaseController.js';

export class MobileAddressController extends BaseController {

    static CONTROLLER_NAME = 'MobileAddress';

    constructor() {
        super();
    }

    /**
     * Bulk creation of mobile addresses (POST /MobileAddress/BulkCreate)
     * @param {object} payload - Object with Currency, MobileUserIds[], MobileAddressLabel, MobileMerchantId, PinCode, Token.
     * @returns {object} API response with errors or creation status.
     */
    async bulkCreate(payload) {
        const required = ['Currency', 'MobileUserIds', 'MobileAddressLabel', 'MobileMerchantId', 'PinCode', 'Token'];
        for (const field of required) {
            if (!(field in payload)) throw new Error(`Field ${field} is required.`);
        }

        const result = await this.post('BulkCreate', payload);
        this.saveArtifact('bulkCreateAddresses', result, 'mobile_addresses_bulk');

        return result;
    }

    /**
     * Retrieves the mobile addresses table (POST /MobileAddress/Get)
     * @param {object} payload - Object with pagination parameters and Token.
     * @returns {object} API response with addresses.
     */
    async get(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Payload must contain Token.');
        }

        const result = await this.post('Get', payload);
        this.saveArtifact('getMobileAddresses', result, 'mobile_addresses_table');

        return result;
    }
}

export default new MobileAddressController();