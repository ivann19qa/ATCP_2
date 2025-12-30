import BaseController from './BaseController.js';

export class MobileUserController extends BaseController {

    static CONTROLLER_NAME = 'MobileUser';

    constructor() {
        super();
    }

    /**
     * Creates a new user (POST /MobileUser/Create)
     * @param {object} payload - Object containing user data and Token
     * @returns {object} API response
     */
    async create(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Payload with Token field is required.'); // Payload с полем Token обязателен. -> Payload with Token field is required.
        }

        const result = await this.post('Create', payload);
        this.saveArtifact('createUser', result, 'new_user');
        return result;
    }

    /**
     * Creates addresses for a user (POST /MobileUser/CreateUserAddresses)
     * @param {object} payload - Object containing UserId, MobileMerchantId, Currencies, PinCode, Token
     * @returns {object} API response
     */
    async createUserAddresses(payload) {
        if (!payload || !payload.UserId || !payload.Currencies || !payload.Token) {
            throw new Error('Payload must contain UserId, Currencies, and Token.'); // Payload должен содержать UserId, Currencies и Token. -> Payload must contain UserId, Currencies, and Token.
        }

        const result = await this.post('CreateUserAddresses', payload);
        const artifactId = `user_${payload.UserId}_addresses`;
        this.saveArtifact('createUserAddresses', result, artifactId);
        return result;
    }

    /**
     * Edits a user (POST /MobileUser/Edit)
     * @param {object} payload - Object containing user Id and Token
     * @returns {object} API response
     */
    async edit(payload) {
        if (!payload || !payload.Id || !payload.Token) {
            throw new Error('Payload must contain Id and Token.'); // Payload должен содержать Id и Token. -> Payload must contain Id and Token.
        }

        const result = await this.post('Edit', payload);
        const artifactId = `user_${payload.Id}_edit`;
        this.saveArtifact('editUser', result, artifactId);
        return result;
    }

    /**
     * Changes the state of a user (POST /MobileUser/SetState)
     * @param {object} payload - Object containing MobileUserId, NewState, and Token
     * @returns {object} API response
     */
    async setState(payload) {
        if (!payload || !payload.MobileUserId || !payload.NewState || !payload.Token) {
            throw new Error('Payload must contain MobileUserId, NewState, and Token.'); // Payload должен содержать MobileUserId, NewState и Token. -> Payload must contain MobileUserId, NewState, and Token.
        }

        const result = await this.post('SetState', payload);
        const artifactId = `user_${payload.MobileUserId}_setState`;
        this.saveArtifact('setState', result, artifactId);
        return result;
    }

}

export default new MobileUserController();