import BaseController from './BaseController.js';

export class MobileNotificationController extends BaseController {

    static CONTROLLER_NAME = 'MobileNotification';

    constructor() {
        super();
    }

    /**
     * Retrieves data for a specific mobile notification by its ID (POST /MobileNotification/GetNotificationById).
     * @param {object} payload - Object containing MobileNotificationId and Token.
     * @returns {object} API response with the full MobileNotification object, including Users and Groups.
     */
    async getById(payload) {
        const required = ['MobileNotificationId', 'Token'];
        for (const field of required) {
            if (!payload || payload[field] === undefined || payload[field] === null) {
                throw new Error(`The field ${field} is required for GetNotificationById.`);
            }
        }

        const result = await this.post('GetNotificationById', payload);
        this.saveArtifact('getNotificationById', result, payload.MobileNotificationId);
        return result;
    }

}

export default new MobileNotificationController();
