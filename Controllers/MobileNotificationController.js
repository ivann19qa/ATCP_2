import BaseController from './BaseController.js';

export class MobileNotificationController extends BaseController {

    static CONTROLLER_NAME = 'MobileNotification';

    constructor() {
        super();
    }
    // Комментарий: live Swagger больше не содержит GetNotificationById, поэтому controller оставлен без endpoint-оберток.
}

export default new MobileNotificationController();
