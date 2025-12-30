import BaseController from './BaseController.js';

export class RolePermissionController extends BaseController {

    static CONTROLLER_NAME = 'RolePermission';

    constructor() {
        super();
    }

    /**
     * Edits a role-permission (POST /RolePermission/Edit)
     * @param {object} payload - Object with Id, RoleId, PermissionId, and Token
     * @returns {object} API response
     */
    async edit(payload) {
        if (!payload || !payload.Id || !payload.RoleId || !payload.PermissionId || !payload.Token) {
            throw new Error('Payload must contain Id, RoleId, PermissionId, and Token.');
        }

        const result = await this.post('Edit', payload);

        this.saveArtifact('editRolePermission', result, `role_${payload.RoleId}_permission_${payload.PermissionId}`);

        return result;
    }

    /**
     * Retrieves a list of role-permissions (POST /RolePermission/Get)
     * @param {object} payload - Object with Page, Count, Token, and optional filters
     * @returns {object} API response
     */
    async get(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Payload must contain Token.');
        }

        const result = await this.post('Get', payload);

        this.saveArtifact('getRolePermissions', result, 'role_permissions_list');

        return result;
    }

    /**
     * Assigns a permission to a role (POST /RolePermission/AssignPermission)
     * @param {object} payload - Object with RoleId, PermissionId, and Token
     * @returns {object} API response
     */
    async assignPermission(payload) {
        if (!payload || !payload.RoleId || !payload.PermissionId || !payload.Token) {
            throw new Error('Payload must contain RoleId, PermissionId, and Token.');
        }

        const result = await this.post('AssignPermission', payload);

        this.saveArtifact('assignPermission', result, `role_${payload.RoleId}_permission_${payload.PermissionId}_assigned`);

        return result;
    }

    /**
     * Removes a permission from a role (POST /RolePermission/RemovePermission)
     * @param {object} payload - Object with Id and Token
     * @returns {object} API response
     */
    async removePermission(payload) {
        if (!payload || !payload.Id || !payload.Token) {
            throw new Error('Payload must contain Id and Token.');
        }

        const result = await this.post('RemovePermission', payload);

        this.saveArtifact('removePermission', result, `role_permission_${payload.Id}_removed`);

        return result;
    }
}

export default new RolePermissionController();