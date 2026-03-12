import BaseController from './BaseController.js';

/**
 * Controller for working with Billing API endpoints (Tariffs and Invoices).
 */
class BillingController extends BaseController {

    static CONTROLLER_NAME = 'Billing'; 

    constructor() {
        super();
    }

    // --- Tariff and Balance Methods ---

    /**
     * Get the current tariff plan (POST /Billing/GetTariff).
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async getTariff(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('GetTariff', payload);
        this.saveArtifact('getTariff', result, 'current');
        return result;
    }

    /**
     * Get user balance (POST /Billing/GetBalance).
     * @param {object} payload - Object with Token.
     * @returns {object} API response with Balance.
     */
    async getBalance(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('GetBalance', payload);
        this.saveArtifact('getBalance', result, 'current');
        return result;
    }

    // --- Invoice Methods ---

    /**
     * Get a list of invoices (POST /Billing/GetInvoices).
     * @param {object} payload - Object with dates, pagination, filters, and Token.
     * @returns {object} API response with a list of Invoices.
     */
    async getInvoices(payload) {
        const result = await this.post('GetInvoices', payload);
        this.saveArtifact('getInvoices', result, 'list');
        return result;
    }

    /**
     * Download client invoices as an Excel file (POST /Billing/GetBillingTransactionsExport).
     * @param {object} payload - Object with dates, Format, and Token.
     * @returns {object} API response (string file data).
     */
    async getBillingTransactionsExport(payload) {
        const result = await this.post('GetBillingTransactionsExport', payload);
        this.saveArtifact('getBillingTransactionsExport', result, 'export');
        return result;
    }
    
    // --- Payment Address Methods ---

    /**
     * Get a payment address for the selected currency and product (POST /Billing/GetPaymentAddress).
     * @param {object} payload - Object with Currency, ProductType, ProductId, and Token.
     * @returns {object} API response.
     */
    async getPaymentAddress(payload) {
        if (!payload?.Currency) throw new Error('Currency is required.');
        const result = await this.post('GetPaymentAddress', payload);
        this.saveArtifact('getPaymentAddress', result, payload.Currency);
        return result;
    }
    
    // --- AML Package Methods ---

    /**
     * Get client's current AML tariff packages (POST /Billing/GetAmlTariffPackages).
     * @param {object} payload - Object with Token.
     * @returns {object} API response with a list of Data.
     */
    async getAmlTariffPackages(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('GetAmlTariffPackages', payload);
        this.saveArtifact('getAmlTariffPackages', result, 'client');
        return result;
    }

    /**
     * Get a list of available AML packages (for purchase) (POST /Billing/ListAmlPackages).
     * @param {object} payload - Object with Token.
     * @returns {object} API response with a list of Packages.
     */
    async listAmlPackages(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('ListAmlPackages', payload);
        this.saveArtifact('listAmlPackages', result, 'available');
        return result;
    }

    /**
     * Purchase an AML package (POST /Billing/BuyAmlPackage).
     * @param {object} payload - Object with PinCode, AmlPackageId, and Token.
     * @returns {object} API response.
     */
    async buyAmlPackage(payload) {
        if (!payload?.AmlPackageId || !payload?.PinCode) throw new Error('AmlPackageId and PinCode are required.');
        const result = await this.post('BuyAmlPackage', payload);
        this.saveArtifact('buyAmlPackage', result, payload.AmlPackageId);
        return result;
    }

    /**
     * Gets PDF invoice for top up order with given parameters
     */
    async getTopUpInvoice(payload = {}, token = null) {
        const result = await this.post('GetTopUpInvoice', payload, token);
        this.saveArtifact('getTopUpInvoice', result, 'auto');
        return result;
    }

    /**
     * AUTO-GENERATED (POST /Billing/GetOrderOverview)
     * @param {object} payload - Object with required fields: Token
     * @returns {object} API response
     */
    async getOrderOverview(payload) {
		if (!payload?.Token) {
			throw new Error('Token is required.');
		}
        const result = await this.post('GetOrderOverview', payload);
        this.saveArtifact('getOrderOverview', result, 'auto');
        return result;
    }

    /**
     * Download client invoices in excel file. (POST /Billing/GetOrderOverviewExport)
     * @param {object} payload - Object with required fields: Token
     * @returns {object} API response
     */
    async getOrderOverviewExport(payload) {
		if (!payload?.Token) {
			throw new Error('Token is required.');
		}
        const result = await this.post('GetOrderOverviewExport', payload);
        this.saveArtifact('getOrderOverviewExport', result, 'auto');
        return result;
    }
}

export default new BillingController();
