import BaseController from './BaseController.js';

export class UpdateController extends BaseController {

    static CONTROLLER_NAME = 'Update';

    constructor() {
        super();
    }

    /**
     * Triggers an immediate wallet update (POST /Update/UpdateWalletNow).
     * @param {object} payload - Object with PinCode and Token.
     * @returns {object} API response.
     */
    async updateWalletNow(payload) {
        if (!payload?.PinCode || !payload.Token) {
            throw new Error('PinCode and Token are required.');
        }

        const result = await this.post('UpdateWalletNow', payload);

        this.saveArtifact('updateWalletNow', result, 'manual');

        return result;
    }
}

export default new UpdateController();