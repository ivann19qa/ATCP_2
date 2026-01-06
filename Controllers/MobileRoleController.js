import BaseController from './BaseController.js';

export class MobileRoleController extends BaseController {
    static CONTROLLER_NAME = 'MobileRole';

    constructor() {
        super();
    }

    /**
     * Выдает шаблон по умолчанию для роли
     */
    async getNewRole(payload = {}, token = null) {
        const result = await this.post('GetNewRole', payload, token);
        this.saveArtifact('getNewRole', result, 'auto');
        return result;
    }

    /**
     * Получить роль по умолчанию
     */
    async getDefaultRole(payload = {}, token = null) {
        const result = await this.post('GetDefaultRole', payload, token);
        this.saveArtifact('getDefaultRole', result, 'auto');
        return result;
    }

    /**
     * Создать роль
     */
    async createRole(payload = {}, token = null) {
        const result = await this.post('CreateRole', payload, token);
        this.saveArtifact('createRole', result, 'auto');
        return result;
    }

    /**
     * Редактировать роль
     */
    async editRole(payload = {}, token = null) {
        const result = await this.post('EditRole', payload, token);
        this.saveArtifact('editRole', result, 'auto');
        return result;
    }

    /**
     * Архивировать роль
     */
    async archiveRole(payload = {}, token = null) {
        const result = await this.post('ArchiveRole', payload, token);
        this.saveArtifact('archiveRole', result, 'auto');
        return result;
    }

    /**
     * Извлечь роль из архива
     */
    async unArchiveRole(payload = {}, token = null) {
        const result = await this.post('UnArchiveRole', payload, token);
        this.saveArtifact('unArchiveRole', result, 'auto');
        return result;
    }

    /**
     * Получить роль по id роли
     */
    async getRole(payload = {}, token = null) {
        const result = await this.post('GetRole', payload, token);
        this.saveArtifact('getRole', result, 'auto');
        return result;
    }

    /**
     * Получить роль по пользователю
     */
    async getRoleByUser(payload = {}, token = null) {
        const result = await this.post('GetRoleByUser', payload, token);
        this.saveArtifact('getRoleByUser', result, 'auto');
        return result;
    }

    /**
     * Получить все роли
     */
    async getAllRoles(payload = {}, token = null) {
        const result = await this.post('GetAllRoles', payload, token);
        this.saveArtifact('getAllRoles', result, 'auto');
        return result;
    }

    /**
     * Назначить роль пользователю
     */
    async assignRoleToUser(payload = {}, token = null) {
        const result = await this.post('AssignRoleToUser', payload, token);
        this.saveArtifact('assignRoleToUser', result, 'auto');
        return result;
    }
}

export default new MobileRoleController();
