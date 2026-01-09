import BaseController from './BaseController.js';

export class ActivityEventController extends BaseController {

    static CONTROLLER_NAME = 'ActivityEvent';

    constructor() {
        super();
    }

    /**
     * Get receive events of activity log
     */
    async listDarkWing(payload = {}, token = null) {
        const result = await this.post('ListDarkWing', payload, token);
        this.saveArtifact('listDarkWing', result, 'auto');
        return result;
    }

    /**
     * AUTO-GENERATED FROM SWAGGER
     */
    async walletReport(payload = {}, token = null) {
        const result = await this.post('WalletReport', payload, token);
        this.saveArtifact('walletReport', result, 'auto');
        return result;
    }
}

export default new ActivityEventController();
