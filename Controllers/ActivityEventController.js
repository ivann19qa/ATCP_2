import BaseController from './BaseController.js';

export class ActivityEventController extends BaseController {

    static CONTROLLER_NAME = 'ActivityEvent';

    constructor() {
        super();
    }

    /**
     * AUTO-GENERATED FROM SWAGGER
     */
    async walletReport(payload = {}, token = null) {
        const result = await this.post('WalletReport', payload, token);
        this.saveArtifact('walletReport', result, 'auto');
        return result;
    }

    /**
     * Get receive events of activity log (POST /ActivityEvent/ListTransactionGate)
     * @param {object} payload - Object with required fields: Token
     * @returns {object} API response
     */
    async listTransactionGate(payload) {
		if (!payload?.Token) {
			throw new Error('Token is required.');
		}
        const result = await this.post('ListTransactionGate', payload);
        this.saveArtifact('listTransactionGate', result, 'auto');
        return result;
    }
}

export default new ActivityEventController();
