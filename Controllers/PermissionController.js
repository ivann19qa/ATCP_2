import BaseController from './BaseController.js';

export class PermissionController extends BaseController {

    /**
     * @type {string} Indicates that this is the Permission controller. // Указывает, что это контроллер Permission. -> Indicates that this is the Permission controller.
     */
    static CONTROLLER_NAME = 'Permission';

    constructor() { 
        super();
    }

    /**
     * Retrieves a list of all permissions in the system. // Получает список всех разрешений в системе. -> Retrieves a list of all permissions in the system.
     * @param {string} token - Session token. // Токен сессии. -> Session token.
     * @returns {object} API response with a list of Permissions. // Ответ API со списком Permissions. -> API response with a list of Permissions.
     */
  async getAllPermissions(tokenOrPayload) {
    const token = typeof tokenOrPayload === 'string' ? tokenOrPayload : tokenOrPayload?.Token;
    if (!token) throw new Error('Token is required for GetAllPermissions.');

    const payload = { Token: token };
    // Поддерживаем вызов со строкой или объектом, чтобы сценарии могли передавать payload с Token.
    const result = await this.post('GetAllPermissions', payload, token);

        this.saveArtifact('getAllPermissions', result, 'list');
        return result;
    }

    /**
     * Retrieves a list of all permissions for a specific user. // Получает список всех разрешений для конкретного пользователя. -> Retrieves a list of all permissions for a specific user.
     * @param {object} payload - Object containing UserId and Token. // Объект, содержащий UserId и Token. -> Object containing UserId and Token.
     * @returns {object} API response with a list of Permissions (array of IDs). // Ответ API со списком Permissions (массив ID). -> API response with a list of Permissions (array of IDs).
     */
    async getUserPermissions(payload) {
        if (!payload?.UserId || !payload?.Token) throw new Error('UserId and Token are required for GetUserPermissions.');

        const result = await this.post('GetUserPermissions', payload, payload.Token); 

        this.saveArtifact('getUserPermissions', result, payload.UserId);
        return result;
    }

    /**
     * Retrieves a list of all presets (templates) with associated permissions. // Получает список всех пресетов (шаблонов) с подвязаннными разрешениями. -> Retrieves a list of all presets (templates) with associated permissions.
     * @param {string} token - Session token. // Токен сессии. -> Session token.
     * @returns {object} API response with a list of PermissionPresets. // Ответ API со списком PermissionPresets. -> API response with a list of PermissionPresets.
     */
  async getPermissionPresets(tokenOrPayload) {
    const token = typeof tokenOrPayload === 'string' ? tokenOrPayload : tokenOrPayload?.Token;
    if (!token) throw new Error('Token is required for GetPermissionPresets.');

    const payload = { Token: token };
    // Позволяем передавать объект с Token, чтобы сценарии не ломались из-за сигнатуры.
    const result = await this.post('GetPermissionPresets', payload, token);

        this.saveArtifact('getPermissionPresets', result, 'presets');
        return result;
    }
    
    /**
     * Retrieves a list of available plugins with corresponding permissions. // Получает список доступных плагинов с соответствующими разрешениями. -> Retrieves a list of available plugins with corresponding permissions.
     * @param {string} token - Session token. // Токен сессии. -> Session token.
     * @returns {object} API response with a list of Plugins. // Ответ API со списком Plugins. -> API response with a list of Plugins.
     */
  async getAvailablePlugins(tokenOrPayload) {
    const token = typeof tokenOrPayload === 'string' ? tokenOrPayload : tokenOrPayload?.Token;
    if (!token) throw new Error('Token is required for GetAvailablePlugins.');

    const payload = { Token: token };
    // Обеспечиваем согласованный способ передачи token для helpers и прикладных вызовов.
    const result = await this.post('GetAvailablePlugins', payload, token);

        this.saveArtifact('getAvailablePlugins', result, 'plugins');
        return result;
    }
}

export default new PermissionController();
