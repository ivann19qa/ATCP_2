import BaseController from './BaseController.js';

export class ReportController extends BaseController {
    static CONTROLLER_NAME = 'Report';

    constructor() {
        super();
    }

    /**
     * Get balance for a period of time grouped by currency
     */
    async getBalance(payload = {}, token = null) {
        const result = await this.post('GetBalance', payload, token);
        this.saveArtifact('getBalance', result, 'auto');
        return result;
    }

    /**
     * Export balance report for a period of time grouped by merchant and currency to excel or csv
     */
    async balanceReportExport(payload = {}, token = null) {
        const result = await this.post('BalanceReportExport', payload, token);
        this.saveArtifact('balanceReportExport', result, 'auto');
        return result;
    }

    /**
     * Export balance report for a period of time grouped by merchant and currency to excel or csv
     */
    async entityChanges(payload = {}, token = null) {
        const result = await this.post('EntityChanges', payload, token);
        this.saveArtifact('entityChanges', result, 'auto');
        return result;
    }

    /**
     * Get zipped logs for a period of time
     */
    async getLogs(payload = {}, token = null) {
        const result = await this.post('GetLogs', payload, token);
        this.saveArtifact('getLogs', result, 'auto');
        return result;
    }
}

export default new ReportController();
