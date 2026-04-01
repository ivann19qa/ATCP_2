import BaseController from './BaseController.js';

export class ReviewController extends BaseController {
    static CONTROLLER_NAME = 'Review';

    constructor() {
        super();
    }

    /**
     * Set review settings for user (POST /Review/ValidateUserSettings)
     * @param {object} payload - Object with required fields: Token, PinCode, ReviewSettings, UserId
     * @returns {object} API response
     */
    async validateUserSettings(payload) {
		if (!payload?.Token || !payload?.PinCode || !payload?.ReviewSettings || !payload?.UserId) {
			throw new Error('Token, PinCode, ReviewSettings, UserId are required.');
		}
        const result = await this.post('ValidateUserSettings', payload);
        this.saveArtifact('validateUserSettings', result, 'auto');
        return result;
    }

    /**
     * Set review settings for user (POST /Review/SetUserSettings)
     * @param {object} payload - Object with required fields: Token, PinCode, ReviewSettings, UserId
     * @returns {object} API response
     */
    async setUserSettings(payload) {
		if (!payload?.Token || !payload?.PinCode || !payload?.ReviewSettings || !payload?.UserId) {
			throw new Error('Token, PinCode, ReviewSettings, UserId are required.');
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
}

export default new ReviewController();
