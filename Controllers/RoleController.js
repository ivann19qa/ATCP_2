import BaseController from './BaseController.js';

export class RoleController extends BaseController {

    static CONTROLLER_NAME = 'Role';

    constructor() { 
        super();
    }

    /**
     * Creates a role (POST /Role/Create)
     * @param {object} payload - Object with Name, Comment, and Token
     * @returns {object} API response
     */
    async create(payload) {
        if (!payload || !payload.Name || !payload.Token) {
            throw new Error('Payload must contain Name and Token.');
        }

        const result = await this.post('Create', payload);

        this.saveArtifact('createRole', result, `role_${payload.Name}`);

        return result;
    }

    /**
     * Edits a role (POST /Role/Edit)
     * @param {object} payload - Object with Id, Name, Comment, and Token
     * @returns {object} API response
     */
    async edit(payload) {
        if (!payload || !payload.Id || !payload.Name || !payload.Token) {
            throw new Error('Payload must contain Id, Name, and Token.');
        }

        const result = await this.post('Edit', payload);

        this.saveArtifact('editRole', result, `role_${payload.Id}`);

        return result;
    }

    /**
     * Deletes a role (POST /Role/Delete)
     * @param {object} payload - Object with Id and Token
     * @returns {object} API response
     */
    async delete(payload) {
        if (!payload || !payload.Id || !payload.Token) {
            throw new Error('Payload must contain Id and Token.');
        }

        const result = await this.post('Delete', payload);

        this.saveArtifact('deleteRole', result, `role_${payload.Id}_deleted`);

        return result;
    }

    /**
     * Retrieves a list of roles (POST /Role/Get)
     * @param {object} payload - Object with Page, Count, Token, and optional filters
     * @returns {object} API response
     */
    async get(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Payload must contain Token.');
        }

        const result = await this.post('Get', payload);

        this.saveArtifact('getRoles', result, 'roles_list');

        return result;
    }

    /**
     * Adds a user to a role (POST /Role/AddUser)
     * @param {object} payload - Object with RoleId, UserId, and Token
     * @returns {object} API response
     */
    async addUser(payload) {
        if (!payload || !payload.RoleId || !payload.UserId || !payload.Token) {
            throw new Error('Payload must contain RoleId, UserId, and Token.');
        }

        const result = await this.post('AddUser', payload);

        this.saveArtifact('addUserToRole', result, `role_${payload.RoleId}_user_${payload.UserId}`);

        return result;
    }

    /**
     * Removes a user from a role (POST /Role/RemoveUser)
     * @param {object} payload - Object with RoleId, UserId, and Token
     * @returns {object} API response
     */
    async removeUser(payload) {
        if (!payload || !payload.RoleId || !payload.UserId || !payload.Token) {
            throw new Error('Payload must contain RoleId, UserId, and Token.');
        }

        const result = await this.post('RemoveUser', payload);

        this.saveArtifact('removeUserFromRole', result, `role_${payload.RoleId}_user_${payload.UserId}_removed`);

        return result;
    }
}

export default new RoleController();