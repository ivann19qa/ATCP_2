import BaseController from './BaseController.js';

export class MobileReportController extends BaseController {

    static CONTROLLER_NAME = 'MobileReport';

    constructor() {
        super();
    }

    /**
     * Retrieves a list of addresses (POST /MobileReport/AddressesReport).
     * @param {object} payload - Object with Token and Format fields.
     * @returns {object} API response.
     */
    async addressesReport(payload = {}) {
        if (!payload?.Token) throw new Error('Token is required.'); // Token обязателен. -> Token is required.
        const result = await this.post('AddressesReport', payload);
        this.saveArtifact('addressesReport', result, 'result');
        return result;
    }

    /**
     * Retrieves transactions (POST /MobileReport/TransactionReport).
     * @param {object} payload - Object with filtering, pagination, and Token.
     * @returns {object} API response with transactions.
     */
    async transactionReport(payload = {}) {
        if (!payload?.Token) throw new Error('Token is required.'); // Token обязателен. -> Token is required.
        const result = await this.post('TransactionReport', payload);
        this.saveArtifact('transactionReport', result, 'result');
        return result;
    }

    /**
     * Retrieves a mobile transaction report in .xlsx or .csv format (POST /MobileReport/GetMobileTransactionReport).
     * @param {object} payload - Object with filtering, pagination, format, and Token.
     * @returns {object} API response (file or file link).
     */
    async getMobileTransactionReport(payload = {}) {
        if (!payload?.Token) throw new Error('Token is required.'); // Token обязателен. -> Token is required.
        const result = await this.post('GetMobileTransactionReport', payload);
        this.saveArtifact('getMobileTransactionReport', result, 'report');
        return result;
    }
}

export default new MobileReportController();