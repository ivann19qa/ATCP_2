import BaseController from './BaseController.js';

export class ReviewController extends BaseController {
    static CONTROLLER_NAME = 'Review';

    constructor() {
        super();
    }

    /**
     * Return list of all approvers (POST /Review/GetAllApprovers)
     * @param {object} payload - Object with required fields: Token
     * @returns {object} API response
     */
    async getAllApprovers(payload) {
		if (!payload?.Token) {
			throw new Error('Token is required.');
		}
        const result = await this.post('GetAllApprovers', payload);
        this.saveArtifact('getAllApprovers', result, 'auto');
        return result;
    }

    /**
     * Method to create withdrawal review for many withdrawal requests.
Limited to 200 items (POST /Review/Review)
     * @param {object} payload - Object with required fields: Token, PinCode, IsApproved, WithdrawalRequestIds
     * @returns {object} API response
     */
    async review(payload) {
        // Комментарий: IsApproved может быть false, поэтому проверяем наличие поля, а не truthy-значение.
        const hasIsApproved = payload && Object.prototype.hasOwnProperty.call(payload, 'IsApproved');
        const hasWithdrawalRequestIds = Array.isArray(payload?.WithdrawalRequestIds) && payload.WithdrawalRequestIds.length > 0;
		if (!payload?.Token || !payload?.PinCode || !hasIsApproved || !hasWithdrawalRequestIds) {
			throw new Error('Token, PinCode, IsApproved, WithdrawalRequestIds are required.');
		}
        const result = await this.post('Review', payload);
        this.saveArtifact('review', result, 'auto');
        return result;
    }

    /**
     * Method to get status of review list
Limited to 200 items (POST /Review/GetStatus)
     * @param {object} payload - Object with required fields: Token, WithdrawalRequestIds
     * @returns {object} API response
     */
    async getStatus(payload) {
        // Комментарий: Swagger требует непустой список WithdrawalRequestIds.
        const hasWithdrawalRequestIds = Array.isArray(payload?.WithdrawalRequestIds) && payload.WithdrawalRequestIds.length > 0;
		if (!payload?.Token || !hasWithdrawalRequestIds) {
			throw new Error('Token, WithdrawalRequestIds are required.');
		}
        const result = await this.post('GetStatus', payload);
        this.saveArtifact('getStatus', result, 'auto');
        return result;
    }

    /**
     * Retrieves payment requests. (POST /Review/GetPaymentRequests)
     * @param {object} payload - Object with required fields: Token
     * @returns {object} API response
     */
    async getPaymentRequests(payload) {
		if (!payload?.Token) {
			throw new Error('Token is required.');
		}
        const result = await this.post('GetPaymentRequests', payload);
        this.saveArtifact('getPaymentRequests', result, 'auto');
        return result;
    }
}

export default new ReviewController();
