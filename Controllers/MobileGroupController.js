import BaseController from './BaseController.js';

export class MobileGroupController extends BaseController {
    static CONTROLLER_NAME = 'MobileGroup';

    constructor() {
        super();
    }

    /**
     * Retrieves a list of all groups (POST /MobileGroup/GetAll)
     * @param {object} payload - { Token }
     */
    async getAll(payload) {
        if (!payload || !payload.Token) {
            throw new Error('The Token field is required for GetAll.');
        }

        const result = await this.post('GetAll', payload);
        this.saveArtifact('getAll', result, 'mobileGroups_all');
        return result;
    }

    /**
     * Creates a new user group (POST /MobileGroup/Create)
     * @param {object} payload - { Name, ParentGroupId, Token }
     */
    async create(payload) {
        const required = ['Name', 'Token'];
        for (const field of required) {
            if (!payload || payload[field] === undefined || payload[field] === null) {
                throw new Error(`The field ${field} is required for Create.`);
            }
        }

        const result = await this.post('Create', payload);
        this.saveArtifact('create', result, `mobileGroup_${payload.Name}`);
        return result;
    }
}

export default new MobileGroupController();