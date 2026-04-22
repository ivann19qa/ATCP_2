import AbstractPublicApiController from './AbstractPublicApiController.js';

class PublicPaymentPageApiController extends AbstractPublicApiController {
    static CONTROLLER_NAME = 'PaymentPageApi';
    static CONTROLLER_ALIAS = 'PublicPaymentPageApi';

    async invoiceInfo(payload = {}) {
        const result = await super.post('InvoiceInfo', payload);
        this.saveArtifact('invoiceInfo', result, payload?.InvoiceId || 'public');
        return result;
    }

    async projectInfo(payload = {}) {
        const result = await super.post('ProjectInfo', payload);
        this.saveArtifact('projectInfo', result, payload?.ProjectId || 'public');
        return result;
    }
}

export default new PublicPaymentPageApiController();
