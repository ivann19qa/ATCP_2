import BaseController from './BaseController.js';

export class MobileNotificationController extends BaseController {

    static CONTROLLER_NAME = 'MobileNotification';

    constructor() {
        super();
    }

    /**
     * Creates and schedules/sends a new mobile notification (POST /MobileNotification/Create).
     * @param {object} payload - Notification data including Message, FileId, ScheduledAt, IsSendNow, MobileUserIds[], PinCode, and Token.
     * @returns {object} API response with the created MobileNotification object.
     */
    async create(payload) {
        const required = ['Message', 'PinCode', 'Token'];
        for (const field of required) {
            if (!payload || payload[field] === undefined || payload[field] === null) {
                throw new Error(`The field ${field} is required for Create.`);
            }
        }

        const result = await this.post('Create', payload);
        this.saveArtifact('createNotification', result, 'new');
        return result;
    }

    /**
     * Deletes a mobile notification by its ID (POST /MobileNotification/Delete).
     * @param {object} payload - Object containing MobileNotificationId, PinCode, and Token.
     * @returns {object} API status response.
     */
    async delete(payload) {
        const required = ['MobileNotificationId', 'PinCode', 'Token'];
        for (const field of required) {
            if (!payload || payload[field] === undefined || payload[field] === null) {
                throw new Error(`The field ${field} is required for Delete.`);
            }
        }

        const result = await this.post('Delete', payload);
        this.saveArtifact('deleteNotification', result, payload.MobileNotificationId);
        return result;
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

    /**
     * Retrieves a list of mobile notifications with filtering and pagination (POST /MobileNotification/GetNotifications).
     * @param {object} payload - Object containing filtering/pagination parameters and Token.
     * @returns {object} API response with the Notifications array, Total, and Offset.
     */
    async getNotifications(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Token is required for GetNotifications.');
        }

        const result = await this.post('GetNotifications', payload);
        this.saveArtifact('getNotificationsList', result, 'list');
        return result;
    }

    /**
     * Edits an existing mobile notification (POST /MobileNotification/Edit).
     * @param {object} payload - Notification data including Id, Message, FileId, ScheduledAt, IsSendNow, MobileUserIds[], PinCode, and Token.
     * @returns {object} API response with the updated MobileNotification object.
     */
    async edit(payload) {
        const required = ['Id', 'Message', 'PinCode', 'Token'];
        for (const field of required) {
            if (!payload || payload[field] === undefined || payload[field] === null) {
                throw new Error(`The field ${field} is required for Edit.`);
            }
        }

        const result = await this.post('Edit', payload);
        this.saveArtifact('editNotification', result, payload.Id);
        return result;
    }
}

export default new MobileNotificationController();