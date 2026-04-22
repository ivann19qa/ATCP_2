import BaseController from './BaseController.js';

export class ReviewController extends BaseController {
    static CONTROLLER_NAME = 'Review';

    constructor() {
        super();
    }

    /**
     * Validate review settings for user (POST /Review/ValidateUserSettings)
     * @param {object} payload - Object with required fields: Token, ReviewSettings, UserId
     * @returns {object} API response
     */
    async validateUserSettings(payload) {
        // Комментарий: фактический backend и swagger-контракт для ValidateUserSettings работают без PinCode.
		if (!payload?.Token || !payload?.ReviewSettings || !payload?.UserId) {
			throw new Error('Token, ReviewSettings, UserId are required.');
		}
        const result = await this.post('ValidateUserSettings', payload);
        this.saveArtifact('validateUserSettings', result, 'auto');
        return result;
    }

    /**
     * Set review settings for user (POST /Review/SetUserSettings)
     * @param {object} payload - Object with required fields: Token, ReviewSettings, UserId
     * @returns {object} API response
     */
    async setUserSettings(payload) {
        // Комментарий: PinCode для SetUserSettings добавляет BaseController по swagger-контракту.
		if (!payload?.Token || !payload?.ReviewSettings || !payload?.UserId) {
			throw new Error('Token, ReviewSettings, UserId are required.');
		}
        const result = await this.post('SetUserSettings', payload);
        this.saveArtifact('setUserSettings', result, 'auto');
        return result;
    }

    /**
     * Delete review settings for user (POST /Review/DeleteUserSettings)
     * @param {object} payload - Object with required fields: Token, UserId
     * @returns {object} API response
     */
    async deleteUserSettings(payload) {
		if (!payload?.Token || !payload?.UserId) {
			throw new Error('Token, UserId are required.');
		}
        const result = await this.post('DeleteUserSettings', payload);
        this.saveArtifact('deleteUserSettings', result, 'auto');
        return result;
    }

    /**
     * Return user review settings (POST /Review/GetUserSettings)
     * @param {object} payload - Object with required fields: Token, UserId
     * @returns {object} API response
     */
    async getUserSettings(payload) {
		if (!payload?.Token || !payload?.UserId) {
			throw new Error('Token, UserId are required.');
		}
        const result = await this.post('GetUserSettings', payload);
        this.saveArtifact('getUserSettings', result, 'auto');
        return result;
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
