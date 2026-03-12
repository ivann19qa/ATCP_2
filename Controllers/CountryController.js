import BaseController from './BaseController.js';

export class CountryController extends BaseController {
    static CONTROLLER_NAME = 'Country';

    constructor() {
        super();
    }

    /**
     * AUTO-GENERATED (POST /Country/GetAll)
     * @param {object} payload - Object with required fields: Token
     * @returns {object} API response
     */
    async getAll(payload) {
		if (!payload?.Token) {
			throw new Error('Token is required.');
		}
        const result = await this.post('GetAll', payload);
        this.saveArtifact('getAll', result, 'auto');
        return result;
    }

    /**
     * AUTO-GENERATED (POST /Country/Update)
     * @param {object} payload - Object with required fields: Token, Countries
     * @returns {object} API response
     */
    async update(payload) {
		if (!payload?.Token || !payload?.Countries) {
			throw new Error('Token, Countries are required.');
		}
        const result = await this.post('Update', payload);
        this.saveArtifact('update', result, 'auto');
        return result;
    }
}

export default new CountryController();
