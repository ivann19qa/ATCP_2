import BaseController from './BaseController.js';

class AdminController extends BaseController {

    static CONTROLLER_NAME = 'Admin';

    constructor() { 
        super();
    }

    // ===============================================
    // --- Методы текущего пользователя (Self) ---
    // ===============================================

    async getSelf(payload) {
        if (!payload?.Token) throw new Error('Token обязателен.');
        const result = await this.post('Self', payload);
        this.saveArtifact('getSelf', result, 'current');
        return result;
    }

    async editSelf(payload) {
        if (!payload?.Token) throw new Error('Token обязателен.');
        const result = await this.post('SelfEdit', payload);
        this.saveArtifact('editSelf', result, 'current');
        return result;
    }
    
    // -----------------------------------------------
    // --- Вспомогательный метод ---
    // -----------------------------------------------

    async getUserName(sessionTokenOrPayload) {
        const token = typeof sessionTokenOrPayload === 'string' 
            ? sessionTokenOrPayload 
            : sessionTokenOrPayload?.Token;

        if (!token) {
            console.warn('getUserName: Токен не предоставлен.');
            return 'unknown_user';
        }
        
        try {
            const result = await this.getSelf({ Token: token });
            const userData = result?.Data || null; 
            const userName = userData?.Name || 'unknown_user';
            
            this.updateUserName(userName);

            return userName;
        } catch (error) {
            console.warn('getUserName: Ошибка при получении /Admin/Self:', error.message);
            return 'unknown_user';
        }
    }

    async getQuotes(payload) {
        return this.post('Cryptocurrency/GetQuotes', payload); 
    }

    // ===============================================
    // --- Методы управления пользователями (CRUD) ---
    // ===============================================

    async create(payload) {
        if (!payload?.Email || !payload?.Name) throw new Error('Email и Name обязательны.');
        const result = await this.post('Create', payload);
        this.saveArtifact('createUser', result, result?.Id ?? 'new');
        return result;
    }

    async edit(payload) {
        if (!payload?.Id) throw new Error('Id пользователя обязателен.');
        const result = await this.post('Edit', payload);
        this.saveArtifact('editUser', result, payload.Id);
        return result;
    }

    async delete(payload) {
        if (!payload?.Id) throw new Error('Id пользователя обязателен.');
        const result = await this.post('Delete', payload);
        this.saveArtifact('deleteUser', result, payload.Id);
        return result;
    }

    async setState(payload) {
        if (!payload?.UserId || !payload?.NewState) throw new Error('UserId и NewState обязательны.');
        const result = await this.post('SetState', payload);
        this.saveArtifact('setUserState', result, payload.UserId);
        return result;
    }

    // ===============================================
    // --- Методы сброса и безопасности ---
    // ===============================================

    async reset(payload) {
        if (!payload?.Id) throw new Error('Id пользователя обязателен.');
        const result = await this.post('Reset', payload);
        this.saveArtifact('resetUser', result, payload.Id);
        return result;
    }
    
    async resetRootTwoFA(payload) {
        if (!payload?.PinCode) throw new Error('PinCode обязателен.');
        const result = await this.post('ResetRootTwoFA', payload);
        this.saveArtifact('resetRootTwoFA', result, 'root');
        return result;
    }
    
    async validatePinCode(payload) {
        if (!payload?.PinCode) throw new Error('PinCode обязателен.');
        const result = await this.post('ValidatePinCode', payload);
        this.saveArtifact('validatePinCode', result, 'check');
        return result;
    }

    // ===============================================
    // --- Методы устройства и истории ---
    // ===============================================

    async listUserDevices(payload) {
        if (!payload?.UserId) throw new Error('UserId обязателен.');
        const result = await this.post('ListUserDevices', payload);
        this.saveArtifact('listUserDevices', result, payload.UserId);
        return result;
    }

    async removeUserDevice(payload) {
        if (!payload?.Id) throw new Error('Id устройства обязателен.');
        const result = await this.post('RemoveUserDevice', payload);
        this.saveArtifact('removeUserDevice', result, payload.Id);
        return result;
    }

    async authorizeUserDevice(payload) {
        if (!payload?.Id) throw new Error('Id устройства обязателен.');
        const result = await this.post('AuthorizeUserDevice', payload);
        this.saveArtifact('authorizeUserDevice', result, payload.Id);
        return result;
    }

    async listLoginHistory(payload) {
        if (!payload?.UserId) throw new Error('UserId обязателен.');
        const result = await this.post('ListLoginHistory', payload);
        this.saveArtifact('listLoginHistory', result, payload.UserId);
        return result;
    }

    async listLoginHistoryReport(payload) {
        if (!payload?.UserId) throw new Error('UserId обязателен.');
        const result = await this.post('ListLoginHistoryReport', payload);
        this.saveArtifact('listLoginHistoryReport', result, payload.UserId);
        return result;
    }
    
    // ===============================================
    // --- Методы мерчантов и просмотра пользователей ---
    // ===============================================

    async listAvailableMerchants(payload) {
        if (!payload?.UserId) throw new Error('UserId обязателен.');
        const result = await this.post('ListAvailableMerchants', payload);
        this.saveArtifact('listAvailableMerchants', result, payload.UserId);
        return result;
    }
    
    async listUsers(payload) {
        const result = await this.post('ListUsers', payload);
        this.saveArtifact('listUsers', result, 'list');
        return result;
    }

    async getUserProfile(payload) {
        if (!payload?.Token) throw new Error('Token обязателен.');
        const result = await this.post('UserProfile', payload);
        this.saveArtifact('getUserProfile', result, 'profile');
        return result;
    }

    // ===============================================
    // --- Методы уведомлений ---
    // ===============================================

    async addNotification(payload) {
        if (!payload?.UserId || !payload?.Event) throw new Error('UserId и Event обязательны.');
        const result = await this.post('AddNotification', payload);
        this.saveArtifact('addNotification', result, payload.UserId);
        return result;
    }

    async editNotification(payload) {
        if (!payload?.Id) throw new Error('Id уведомления обязателен.');
        const result = await this.post('EditNotification', payload);
        this.saveArtifact('editNotification', result, payload.Id);
        return result;
    }

    async deleteNotification(payload) {
        if (!payload?.Id) throw new Error('Id уведомления обязателен.');
        const result = await this.post('DeleteNotification', payload);
        this.saveArtifact('deleteNotification', result, payload.Id);
        return result;
    }

    async enableNotifications(payload) {
        if (typeof payload.Enable !== 'boolean') throw new Error('Enable (boolean) обязателен.');
        const result = await this.post('EnableNotifications', payload);
        this.saveArtifact('enableNotifications', result, 'toggle');
        return result;
    }

    async testNotification(payload) {
        if (!payload?.ChatId) throw new Error('ChatId обязателен.');
        const result = await this.post('TestNotification', payload);
        this.saveArtifact('testNotification', result, payload.ChatId);
        return result;
    }

    async listNotifications(payload) {
        const result = await this.post('ListNotifications', payload);
        this.saveArtifact('listNotifications', result, 'list');
        return result;
    }

    async changeInterfaceLanguage(payload) {
        if (!payload?.Language) throw new Error('Language обязателен.');
        const result = await this.post('ChangeInterfaceLanguage', payload);
        this.saveArtifact('changeInterfaceLanguage', result, payload.Language);
        return result;
    }

    /**
     * Get gui settings for current user
     */
    async getGuiSettings(payload = {}, token = null) {
        const result = await this.post('GetGuiSettings', payload, token);
        this.saveArtifact('getGuiSettings', result, 'auto');
        return result;
    }

    /**
     * Set current user gui settings
     */
    async setGuiSettings(payload = {}, token = null) {
        const result = await this.post('SetGuiSettings', payload, token);
        this.saveArtifact('setGuiSettings', result, 'auto');
        return result;
    }
}

export default new AdminController();
