import BaseController from './BaseController.js';

class TransactionController extends BaseController {

    static CONTROLLER_NAME = 'Transaction';

    constructor() { 
        super();
    }

    /**
     * Retrieves transaction details, including parts and available address balances (POST /Transaction/GetTransaction).
     * @param {object} payload - Object with transaction Id and Token.
     * @returns {object} API response with transaction details.
     */
    async getTransaction(payload) {
        if (!payload?.Id) throw new Error('Transaction Id is required.');
        const result = await this.post('GetTransaction', payload);
        this.saveArtifact('getTransaction', result, payload.Id);
        return result;
    }

    /**
     * Moves transactions in process to the top of the queue (POST /Transaction/MoveToTopOfQueue).
     * @param {object} payload - Object with Ids (array of transaction IDs), PinCode, and Token.
     * @returns {object} API response.
     */
    async moveToTopOfQueue(payload) {
        if (!payload?.Ids || payload.Ids.length === 0) throw new Error('Transaction Ids are required.');
        const result = await this.post('MoveToTopOfQueue', payload);
        this.saveArtifact('moveToTopOfQueue', result, 'ids');
        return result;
    }

    /**
     * Sends transaction notifications manually (POST /Transaction/SendNotificationManually).
     * @param {object} payload - Object with Ids (array of transaction IDs) and Token.
     * @returns {object} API response.
     */
    async sendNotificationManually(payload) {
        if (!payload?.Ids || payload.Ids.length === 0) throw new Error('Transaction Ids are required.');
        const result = await this.post('SendNotificationManually', payload);
        this.saveArtifact('sendNotificationManually', result, 'ids');
        return result;
    }

    /**
     * Retrieves transactions in process by filter (POST /Transaction/GetTransactionsInProcess).
     * @param {object} payload - Object with filters, pagination, and Token.
     * @returns {object} API response with a list of Transactions.
     */
    async getTransactionsInProcess(payload) {
        const result = await this.post('GetTransactionsInProcess', payload);
        this.saveArtifact('getTransactionsInProcess', result, 'list');
        return result;
    }

    /**
     * Retrieves transaction data by the given filter (POST /Transaction/GetTransactions).
     * @param {object} payload - Object with filters, pagination, and Token.
     * @returns {object} API response with a list of Transactions.
     */
    async getTransactions(payload) {
        const result = await this.post('GetTransactions', payload);
        this.saveArtifact('getTransactions', result, 'list');
        return result;
    }

    /**
     * Retrieves a bulk withdrawal report by transaction ID (POST /Transaction/GetBulkWithdrawalReport).
     * @param {object} payload - Object with Format, TransactionId, and Token.
     * @returns {object} API response (presumably file string data).
     */
    async getBulkWithdrawalReport(payload) {
        if (!payload?.TransactionId) throw new Error('TransactionId is required.');
        const result = await this.post('GetBulkWithdrawalReport', payload);
        this.saveArtifact('getBulkWithdrawalReport', result, payload.TransactionId);
        return result;
    }

    /**
     * Retrieves a general transaction report (excluding Queued and Failed) (POST /Transaction/GetTransactionsReport).
     * @param {object} payload - Object with dates, filters, Format, and Token.
     * @returns {object} API response (presumably file string data).
     */
    async getTransactionsReport(payload) {
        const result = await this.post('GetTransactionsReport', payload);
        this.saveArtifact('getTransactionsReport', result, 'report');
        return result;
    }

    /**
     * Retrieves a list of repeating transactions by ID (POST /Transaction/ListRepeat).
     * @param {object} payload - Object with the original transaction Id and Token.
     * @returns {object} API response with a list of Transactions.
     */
    async listRepeat(payload) {
        if (!payload?.Id) throw new Error('Transaction Id is required.');
        const result = await this.post('ListRepeat', payload);
        this.saveArtifact('listRepeat', result, payload.Id);
        return result;
    }

    /**
     * Sets a comment for a transaction (POST /Transaction/SetComment).
     * @param {object} payload - Object with TransactionId, Comment, and Token.
     * @returns {object} API response.
     */
    async setComment(payload) {
        if (!payload?.TransactionId) throw new Error('TransactionId is required.');
        const result = await this.post('SetComment', payload);
        this.saveArtifact('setComment', result, payload.TransactionId);
        return result;
    }
}

export default new TransactionController();