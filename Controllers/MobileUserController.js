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


    /**
     * Change state of grops and users in groups
     */
    async setStateByGroups(payload = {}, token = null) {
        const result = await this.post('SetStateByGroups', payload, token);
        this.saveArtifact('setStateByGroups', result, 'auto');
        return result;
    }

    /**
     * Set mobile user archive status
IsArchive = true make move user to archive
IsArchive = false make user unarchive
     */
    async setArchiveStatus(payload = {}, token = null) {
        const result = await this.post('SetArchiveStatus', payload, token);
        this.saveArtifact('setArchiveStatus', result, 'auto');
        return result;
    }

    /**
     * Получить всех пользователей
     */
    async getAllUsers(payload = {}, token = null) {
        const result = await this.post('GetAllUsers', payload, token);
        this.saveArtifact('getAllUsers', result, 'auto');
        return result;
    }

    /**
     * Получить всех пользователей
     */
    async getAllUsersShort(payload = {}, token = null) {
        const result = await this.post('GetAllUsersShort', payload, token);
        this.saveArtifact('getAllUsersShort', result, 'auto');
        return result;
    }

    /**
     * AUTO-GENERATED FROM SWAGGER
     */
    async resetUserData(payload = {}, token = null) {
        const result = await this.post('ResetUserData', payload, token);
        this.saveArtifact('resetUserData', result, 'auto');
        return result;
    }

    /**
     * Создание пользователя по списку из фронта.
     */
    async bulkUserCreate(payload = {}, token = null) {
        const result = await this.post('BulkUserCreate', payload, token);
        this.saveArtifact('bulkUserCreate', result, 'auto');
        return result;
    }
}

export default new MobileUserController();