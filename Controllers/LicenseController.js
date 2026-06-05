import BaseController from './BaseController.js';

export class LicenseController extends BaseController {
    static CONTROLLER_NAME = 'License';

    constructor() {
        super();
    }

    /**
     * AUTO-GENERATED (POST /License/GetInfo)
     * @param {object} payload - Request payload (optional or bodyless)
     * @returns {object} API response
     */
    async getInfo(payload) {
        const result = await this.post('GetInfo', payload);
        this.saveArtifact('getInfo', result, 'auto');
        return result;
    }

    /**
     * Retrieves the MSA (Master Service Agreement) document. (POST /License/GetMSA)
     * @param {object} payload - Object with required fields: Token
     * @returns {object} API response
     */
    async getMSA(payload) {
		if (!payload?.Token) {
			throw new Error('Token is required.');
		}
        const result = await this.post('GetMSA', payload);
        this.saveArtifact('getMSA', result, 'auto');
        return result;
    }

    /**
     * Retrieves the MSA (Master Service Agreement) document for the first login flow.
Available only for root users during the registration process before it is completed. (POST /License/GetFirstLoginMSA)
     * @param {object} payload - Request payload (optional or bodyless)
     * @returns {object} API response
     */
    async getFirstLoginMSA(payload) {
        const result = await this.post('GetFirstLoginMSA', payload);
        this.saveArtifact('getFirstLoginMSA', result, 'auto');
        return result;
    }

    /**
     * Confirms that the root user has accepted the MSA (POST /License/MSAConfirmProcess)
     * @param {object} payload - Object with required fields: Token, ClientLocalTime, ContentHeight, EventUUID, InteractionDuration, InteractionLockState, IsScrollEndReached, UserAgent, ViewportHeight
     * @returns {object} API response
     */
    async mSAConfirmProcess(payload) {
		if (!payload?.Token || !payload?.ClientLocalTime || !payload?.ContentHeight || !payload?.EventUUID || !payload?.InteractionDuration || !payload?.InteractionLockState || !payload?.IsScrollEndReached || !payload?.UserAgent || !payload?.ViewportHeight) {
			throw new Error('Token, ClientLocalTime, ContentHeight, EventUUID, InteractionDuration, InteractionLockState, IsScrollEndReached, UserAgent, ViewportHeight are required.');
		}
        const result = await this.post('MSAConfirmProcess', payload);
        this.saveArtifact('mSAConfirmProcess', result, 'auto');
        return result;
    }

    /**
     * Confirms MSA acceptance during the first login flow. (POST /License/MSAConfirmFirstLoginProcess)
     * @param {object} payload - Object with required fields: Token, ClientLocalTime, ContentHeight, EventUUID, InteractionDuration, InteractionLockState, IsScrollEndReached, UserAgent, ViewportHeight
     * @returns {object} API response
     */
    async mSAConfirmFirstLoginProcess(payload) {
		if (!payload?.Token || !payload?.ClientLocalTime || !payload?.ContentHeight || !payload?.EventUUID || !payload?.InteractionDuration || !payload?.InteractionLockState || !payload?.IsScrollEndReached || !payload?.UserAgent || !payload?.ViewportHeight) {
			throw new Error('Token, ClientLocalTime, ContentHeight, EventUUID, InteractionDuration, InteractionLockState, IsScrollEndReached, UserAgent, ViewportHeight are required.');
		}
        const result = await this.post('MSAConfirmFirstLoginProcess', payload);
        this.saveArtifact('mSAConfirmFirstLoginProcess', result, 'auto');
        return result;
    }

    /**
     * Retrieves the PrivacyNotice document and status. (POST /License/GetPrivacyNotice)
     * @param {object} payload - Object with required fields: Token
     * @returns {object} API response
     */
    async getPrivacyNotice(payload) {
		if (!payload?.Token) {
			throw new Error('Token is required.');
		}
        const result = await this.post('GetPrivacyNotice', payload);
        this.saveArtifact('getPrivacyNotice', result, 'auto');
        return result;
    }

    /**
     * Retrieves the PrivacyNotice document and status. (POST /License/GetFirstLoginPrivacyNotice)
     * @param {object} payload - Request payload (optional or bodyless)
     * @returns {object} API response
     */
    async getFirstLoginPrivacyNotice(payload) {
        const result = await this.post('GetFirstLoginPrivacyNotice', payload);
        this.saveArtifact('getFirstLoginPrivacyNotice', result, 'auto');
        return result;
    }

    /**
     * Save the PrivacyNotice document acceptance. (POST /License/CreatePrivacyNoticeAcceptance)
     * @param {object} payload - Object with required fields: Token
     * @returns {object} API response
     */
    async createPrivacyNoticeAcceptance(payload) {
		if (!payload?.Token) {
			throw new Error('Token is required.');
		}
        const result = await this.post('CreatePrivacyNoticeAcceptance', payload);
        this.saveArtifact('createPrivacyNoticeAcceptance', result, 'auto');
        return result;
    }

    /**
     * Save the PrivacyNotice document acceptance. (POST /License/CreateFirstLoginPNAcceptance)
     * @param {object} payload - Request payload (optional or bodyless)
     * @returns {object} API response
     */
    async createFirstLoginPNAcceptance(payload) {
        const result = await this.post('CreateFirstLoginPNAcceptance', payload);
        this.saveArtifact('createFirstLoginPNAcceptance', result, 'auto');
        return result;
    }

    /**
     * Send to the root email the MSA (Master Service Agreement) in PDF document attachment. (POST /License/SendMSAPdf)
     * @param {object} payload - Object with required fields: Token
     * @returns {object} API response
     */
    async sendMSAPdf(payload) {
		if (!payload?.Token) {
			throw new Error('Token is required.');
		}
        const result = await this.post('SendMSAPdf', payload);
        this.saveArtifact('sendMSAPdf', result, 'auto');
        return result;
    }

    /**
     * Retrieves the MSA (Master Service Agreement) in PDF document. (POST /License/GetMSAPdf)
     * @param {object} payload - Object with required fields: Token
     * @returns {object} API response
     */
    async getMSAPdf(payload) {
		if (!payload?.Token) {
			throw new Error('Token is required.');
		}
        const result = await this.post('GetMSAPdf', payload);
        this.saveArtifact('getMSAPdf', result, 'auto');
        return result;
    }

    /**
     * Send to the root email the MSA (Master Service Agreement) in PDF document attachment for the first login flow.
Available only for root users during the registration process before it is completed. (POST /License/SendFirstLoginMSAPdf)
     * @param {object} payload - Request payload (optional or bodyless)
     * @returns {object} API response
     */
    async sendFirstLoginMSAPdf(payload) {
        const result = await this.post('SendFirstLoginMSAPdf', payload);
        this.saveArtifact('sendFirstLoginMSAPdf', result, 'auto');
        return result;
    }

    /**
     * Retrieves the MSA (Master Service Agreement) in PDF document for the first login flow.
Available only for root users during the registration process before it is completed. (POST /License/GetFirstLoginMSAPdf)
     * @param {object} payload - Request payload (optional or bodyless)
     * @returns {object} API response
     */
    async getFirstLoginMSAPdf(payload) {
        const result = await this.post('GetFirstLoginMSAPdf', payload);
        this.saveArtifact('getFirstLoginMSAPdf', result, 'auto');
        return result;
    }
}

export default new LicenseController();
