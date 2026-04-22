import AbstractPublicApiController from './AbstractPublicApiController.js';

class PublicReportController extends AbstractPublicApiController {
    static CONTROLLER_NAME = 'Report';
    static CONTROLLER_ALIAS = 'PublicReport';

    async walletBalance(payload = {}) {
        const result = await super.post('WalletBalance', payload);
        this.saveArtifact('walletBalance', result, 'public');
        return result;
    }
}

export default new PublicReportController();
