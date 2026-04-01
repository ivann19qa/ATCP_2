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
}

export default new LicenseController();
