import BaseController from './BaseController.js';

class WithdrawalController extends BaseController {

    static CONTROLLER_NAME = 'Withdrawal';

    constructor() { 
        super();
    }

    // --- Methods for AutoWithdrawal Management ---

    /**
     * Creates an AutoWithdrawal (POST /Withdrawal/Create).
     * @param {object} payload - Object with MerchantId, CryptoCurrency, addresses, PinCode, and Token.
     * @returns {object} API response.
     */
    async createAutoWithdrawal(payload) {
        if (!payload?.MerchantId || !payload?.CryptoCurrency) throw new Error('MerchantId and CryptoCurrency are required.');
        const result = await this.post('Create', payload);
        this.saveArtifact('createAutoWithdrawal', result, payload.MerchantId);
        return result;
    }

    /**
     * Edits an AutoWithdrawal (POST /Withdrawal/Edit).
     * @param {object} payload - Object with Id, CryptoCurrency, addresses, PinCode, and Token.
     * @returns {object} API response.
     */
    async editAutoWithdrawal(payload) {
        if (!payload?.Id) throw new Error('AutoWithdrawal Id is required.');
        const result = await this.post('Edit', payload);
        this.saveArtifact('editAutoWithdrawal', result, payload.Id);
        return result;
    }

    /**
     * Retrieves a list of AutoWithdrawals by filter (POST /Withdrawal/Get).
     * @param {object} payload - Object with pagination, filters, and Token.
     * @returns {object} API response.
     */
    async getAutoWithdrawals(payload) {
        const result = await this.post('Get', payload);
        this.saveArtifact('getAutoWithdrawals', result, 'list');
        return result;
    }

    /**
     * Deletes an AutoWithdrawal (POST /Withdrawal/Delete).
     * @param {object} payload - Object with AutoWithdrawal Id, PinCode, and Token.
     * @returns {object} API response.
     */
    async deleteAutoWithdrawal(payload) {
        if (!payload?.Id) throw new Error('AutoWithdrawal Id is required.');
        const result = await this.post('Delete', payload);
        this.saveArtifact('deleteAutoWithdrawal', result, payload.Id);
        return result;
    }
    
    // --- Methods for Manual Withdrawal ---

    // --- Methods for Fees and Reports ---

    /**
     * Replaces a transaction with a higher fee (Replace By Fee) (POST /Withdrawal/ReplaceByFee).
     * @param {object} payload - Object with TxId, new Commission, PinCode, and Token.
     * @returns {object} API response.
     */
    async replaceByFee(payload) {
        if (!payload?.TxId || !payload?.Commission) throw new Error('TxId and Commission are required.');
        const result = await this.post('ReplaceByFee', payload);
        this.saveArtifact('replaceByFee', result, payload.TxId);
        return result;
    }
    
    /**
     * Calculates the commission for a withdrawal (POST /Withdrawal/CalculateCommission).
     * @param {object} payload - Object with CryptoCurrency, Addresses, Amount, and Token.
     * @returns {object} API response with CommissionInfo.
     */
    async calculateCommission(payload) {
        if (!payload?.CryptoCurrency || !payload?.Amount) throw new Error('CryptoCurrency and Amount are required.');
        const result = await this.post('CalculateCommission', payload);
        this.saveArtifact('calculateCommission', result, payload.CryptoCurrency);
        return result;
    }

    // --- Methods for Bulk Withdrawal ---

    /**
     * Validates and prepares data for a bulk withdrawal (POST /Withdrawal/BulkWithdrawalPrepare).
     * @param {object} payload - Object with WithdrawalType, Withdrawals (array), and Token.
     * @returns {object} API response with prepared data.
     */
  async bulkWithdrawalPrepare(payload) {
      // Allow file-based import (FilesId) without inline Withdrawals.
      const hasWithdrawals = Array.isArray(payload?.Withdrawals) && payload.Withdrawals.length > 0;
      const hasFiles = Array.isArray(payload?.FilesId) && payload.FilesId.length > 0;
      if (!hasWithdrawals && !hasFiles) throw new Error('Withdrawals or FilesId are required.');
      const result = await this.post('BulkWithdrawalPrepare', payload);
      this.saveArtifact('bulkWithdrawalPrepare', result, 'prepare');
      return result;
  }

    /**
     * Performs a bulk withdrawal (POST /Withdrawal/BulklWithdrawal).
     * NOTE: The backend on the stand exposes "BulklWithdrawal".
     * @param {object} payload - Object with prepared withdrawal Id (or Ids), PinCode, and Token.
     * @returns {object} API response.
     */
    async bulkWithdrawal(payload) {
        if (!payload?.Id && (!payload?.Ids || payload.Ids.length === 0)) throw new Error('Id or Ids are required.');
        // Use the actual endpoint name from the stand.
        const result = await this.post('BulklWithdrawal', payload);
        this.saveArtifact('bulkWithdrawal', result, payload.Id ?? 'bulk');
        return result;
    }
    
    // --- Methods for Proxy Withdrawal ---

    /**
     * Validates and prepares data for a proxy withdrawal (POST /Withdrawal/ProxyWithdrawalPrepare).
     * @param {object} payload - Object with Addresses, DestinationAddress, Amount, and Token.
     * @returns {object} API response with ProxyWithdrawalPrepareResult.
     */
    async proxyWithdrawalPrepare(payload) {
        if (!payload?.DestinationAddress || !payload?.Amount) throw new Error('DestinationAddress and Amount are required.');
        const result = await this.post('ProxyWithdrawalPrepare', payload);
        this.saveArtifact('proxyWithdrawalPrepare', result, 'prepare');
        return result;
    }

    /**
     * Confirms a proxy withdrawal (POST /Withdrawal/ProxyWithdrawalConfirm).
     * @param {object} payload - Object with prepared proxy withdrawal Id, PinCode, and Token.
     * @returns {object} API response.
     */
    async proxyWithdrawalConfirm(payload) {
        if (!payload?.Id) throw new Error('Prepared withdrawal Id is required.');
        const result = await this.post('ProxyWithdrawalConfirm', payload);
        this.saveArtifact('proxyWithdrawalConfirm', result, payload.Id);
        return result;
    }

    /**
     * Cancels a proxy withdrawal (POST /Withdrawal/ProxyWithdrawalCancel).
     * @param {object} payload - Object with Ids of withdrawals to cancel, PinCode, and Token.
     * @returns {object} API response.
     */
    async proxyWithdrawalCancel(payload) {
        if (!payload?.Ids || payload.Ids.length === 0) throw new Error('Ids of withdrawals to cancel are required.');
        const result = await this.post('ProxyWithdrawalCancel', payload);
        this.saveArtifact('proxyWithdrawalCancel', result, 'cancel');
        return result;
    }

    /**
     * Retrieves a list of proxy withdrawals (POST /Withdrawal/GetProxyWithdrawals).
     * @param {object} payload - Object with filters, pagination, and Token.
     * @returns {object} API response with a list of ProxyWithdrawals.
     */
    async getProxyWithdrawals(payload) {
        const result = await this.post('GetProxyWithdrawals', payload);
        this.saveArtifact('getProxyWithdrawals', result, 'list');
        return result;
    }

    /**
     * Retrieves proxy withdrawal details (POST /Withdrawal/GetProxyWithdrawal).
     * @param {object} payload - Object with ProxyWithdrawalId and Token.
     * @returns {object} API response with ProxyWithdrawal details.
     */
    async getProxyWithdrawal(payload) {
        if (!payload?.ProxyWithdrawalId) throw new Error('ProxyWithdrawalId is required.');
        const result = await this.post('GetProxyWithdrawal', payload);
        this.saveArtifact('getProxyWithdrawal', result, payload.ProxyWithdrawalId);
        return result;
    }

    /**
     * Prepares to cover a proxy withdrawal shortfall (POST /Withdrawal/ProxyWithdrawalCoverShortfallPrepare).
     * @param {object} payload - Object with ProxyWithdrawalId, Addresses, and Token.
     * @returns {object} API response with ProxyWithdrawalPrepareResult.
     */
    async proxyWithdrawalCoverShortfallPrepare(payload) {
        if (!payload?.ProxyWithdrawalId) throw new Error('ProxyWithdrawalId is required.');
        const result = await this.post('ProxyWithdrawalCoverShortfallPrepare', payload);
        this.saveArtifact('proxyWithdrawalCoverShortfallPrepare', result, payload.ProxyWithdrawalId);
        return result;
    }

    /**
     * Confirms covering a proxy withdrawal shortfall (POST /Withdrawal/ProxyWithdrawalCoverShortfallConfirm).
     * @param {object} payload - Object with prepared withdrawal Id, PinCode, and Token.
     * @returns {object} API response.
     */
    async proxyWithdrawalCoverShortfallConfirm(payload) {
        if (!payload?.Id) throw new Error('Prepared withdrawal Id is required.');
        const result = await this.post('ProxyWithdrawalCoverShortfallConfirm', payload);
        this.saveArtifact('proxyWithdrawalCoverShortfallConfirm', result, payload.Id);
        return result;
    }

    /**
     * Retrieves proxy withdrawal statuses (POST /Withdrawal/ProxyWithdrawalsStatus).
     * @param {object} payload - Object with Token.
     * @returns {object} API response with InterventionRequired and SendingError.
     */
    async getProxyWithdrawalsStatus(payload) {
        const result = await this.post('ProxyWithdrawalsStatus', payload);
        this.saveArtifact('getProxyWithdrawalsStatus', result, 'status');
        return result;
    }
    
    /**
     * Repeats a proxy transaction (POST /Withdrawal/RepeatProxyTransaction).
     * @param {object} payload - Object with transaction Id and Token.
     * @returns {object} API response.
     */
    async repeatProxyTransaction(payload) {
        if (!payload?.Id) throw new Error('Transaction Id is required.');
        const result = await this.post('RepeatProxyTransaction', payload);
        this.saveArtifact('repeatProxyTransaction', result, payload.Id);
        return result;
    }

    /**
     * Retrieves a proxy withdrawal report (POST /Withdrawal/GetProxyWithdrawalReport).
     * @param {object} payload - Object with filters, dates, Format, and Token.
     * @returns {object} API response (file string data).
     */
    async getProxyWithdrawalReport(payload) {
        const result = await this.post('GetProxyWithdrawalReport', payload);
        this.saveArtifact('getProxyWithdrawalReport', result, 'report');
        return result;
    }

    // --- Methods for Balance and Cancellation ---

    /**
     * Retrieves the available balance on merchants for auto-withdrawal (POST /Withdrawal/GetAutoWithdrawalMerchantBalance).
     * NOTE: Field name "MerchantchId" is kept as in the original code.
     * @param {object} payload - Object with MerchantchId, QuarantineFilter, and Token.
     * @returns {object} API response with a list of Balance.
     */
    async getAutoWithdrawalMerchantBalance(payload) {
        if (!payload?.MerchantchId) throw new Error('MerchantchId is required.');
        const result = await this.post('GetAutoWithdrawalMerchantBalance', payload);
        this.saveArtifact('getAutoWithdrawalMerchantBalance', result, payload.MerchantchId);
        return result;
    }

    /**
     * Cancels transactions with 'Processing' status (POST /Withdrawal/CancelTransactions).
     * @param {object} payload - Object with TransactionIds, PinCode, and Token.
     * @returns {object} API response.
     */
    async cancelTransactions(payload) {
        if (!payload?.TransactionIds || payload.TransactionIds.length === 0) throw new Error('TransactionIds are required.');
        const result = await this.post('CancelTransactions', payload);
        this.saveArtifact('cancelTransactions', result, 'cancel');
        return result;
    }

    /**
     * Cancels prepared transactions and releases reserved balances (POST /Withdrawal/CancelWathdrawalPrepare).
     * NOTE: Endpoint name "CancelWathdrawalPrepare" is kept as in the original code.
     * @param {object} payload - Object with WithdrawalPreparedIds and Token.
     * @returns {object} API response.
     */
    async cancelWithdrawalPrepare(payload) {
        if (!payload?.WithdrawalPreparedIds || payload.WithdrawalPreparedIds.length === 0) throw new Error('WithdrawalPreparedIds are required.');
        const result = await this.post('CancelWathdrawalPrepare', payload);
        this.saveArtifact('cancelWithdrawalPrepare', result, 'cancel');
        return result;
    }

    // --- Methods for Review ---

    /**
     * Creates a withdrawal review (single) (POST /Withdrawal/WithdrawalReview).
     * @param {object} payload - Object with Id, IsApproved, Comment, PinCode, and Token.
     * @returns {object} API response.
     */
    async withdrawalReview(payload) {
        if (!payload?.Id) throw new Error('Withdrawal Id is required.');
        const result = await this.post('WithdrawalReview', payload);
        this.saveArtifact('withdrawalReview', result, payload.Id);
        return result;
    }

    /**
     * Creates a withdrawal review (bulk) (POST /Withdrawal/BulkWithdrawalReview).
     * @param {object} payload - Object with Ids, IsApproved, Comment, PinCode, and Token.
     * @returns {object} API response.
     */
    async bulkWithdrawalReview(payload) {
        if (!payload?.Ids || payload.Ids.length === 0) throw new Error('Withdrawal Ids are required.');
        const result = await this.post('BulkWithdrawalReview', payload);
        this.saveArtifact('bulkWithdrawalReview', result, 'bulk');
        return result;
    }

    /**
     * Retrieves withdrawal review details (POST /Withdrawal/WithdrawalReviewDetails).
     * @param {object} payload - Object with withdrawal Id and Token.
     * @returns {object} API response with WithdrawalReviewDetails.
     */
    async getWithdrawalReviewDetails(payload) {
        if (!payload?.Id) throw new Error('Withdrawal Id is required.');
        const result = await this.post('WithdrawalReviewDetails', payload);
        this.saveArtifact('getWithdrawalReviewDetails', result, payload.Id);
        return result;
    }

    /**
     * Retrieves a list of withdrawal strategies (POST /Withdrawal/GetStrategies).
     * Returns a list of strategies and the default strategy.
     * @param {object} payload - Object with Token.
     * @returns {object} API response with a list of withdrawal strategies.
     */
    async getStrategies(payload) {
        const result = await this.post('GetStrategies', payload);
        this.saveArtifact('getStrategies', result);
        return result;
    }

    /**
     * Retrieves payment requests.
     */
    async getPaymentRequests(payload = {}, token = null) {
        const result = await this.post('GetPaymentRequests', payload, token);
        this.saveArtifact('getPaymentRequests', result, 'auto');
        return result;
    }

    /**
     * Retrieves Pending AML Check Addresses.
     */
    async getAmlPendingAddresses(payload = {}, token = null) {
        const result = await this.post('GetAmlPendingAddresses', payload, token);
        this.saveArtifact('getAmlPendingAddresses', result, 'auto');
        return result;
    }

    /**
     * AUTO-GENERATED FROM SWAGGER
     */
    async proxyWithdrawalForce(payload = {}, token = null) {
        const result = await this.post('ProxyWithdrawalForce', payload, token);
        this.saveArtifact('proxyWithdrawalForce', result, 'auto');
        return result;
    }

    /**
     * Method to withdrawal review details by request id.
     */
    async withdrawalReviewRequestDetails(payload = {}, token = null) {
        const result = await this.post('WithdrawalReviewRequestDetails', payload, token);
        this.saveArtifact('withdrawalReviewRequestDetails', result, 'auto');
        return result;
    }

    /**
     * Method to withdrawal review details for many orders by requestids
Limited to 200 items
     */
    async bulkWithdrawalReviewRequestDetails(payload = {}, token = null) {
        const result = await this.post('BulkWithdrawalReviewRequestDetails', payload, token);
        this.saveArtifact('bulkWithdrawalReviewRequestDetails', result, 'auto');
        return result;
    }

    /**
     * Method to withdrawal review details for many orders
Limited to 200 items
     */
    async bulkWithdrawalReviewDetails(payload = {}, token = null) {
        const result = await this.post('BulkWithdrawalReviewDetails', payload, token);
        this.saveArtifact('bulkWithdrawalReviewDetails', result, 'auto');
        return result;
    }

    /**
     * Calculates the safety level high commission based on the provided request data.
     */
    async calculateSafetyLevelGrossAmount(payload = {}, token = null) {
        const result = await this.post('CalculateSafetyLevelGrossAmount', payload, token);
        this.saveArtifact('calculateSafetyLevelGrossAmount', result, 'auto');
        return result;
    }

    /**
     * Calculating payment options.
     */
    async calculate(payload = {}, token = null) {
        const result = await this.post('Calculate', payload, token);
        this.saveArtifact('calculate', result, 'auto');
        return result;
    }

    /**
     * Preparing withdrawal.
     */
    async prepare(payload = {}, token = null) {
        const result = await this.post('Prepare', payload, token);
        this.saveArtifact('prepare', result, 'auto');
        return result;
    }

    /**
     * Confirmation of withdrawal.
     */
    async confirm(payload = {}, token = null) {
        const result = await this.post('Confirm', payload, token);
        this.saveArtifact('confirm', result, 'auto');
        return result;
    }

    /**
     * AUTO-GENERATED (POST /Withdrawal/ManualWithdrawalPrepare)
     * @param {object} payload - Object with required fields: Token, Amount, CommissionType, CryptoCurrency, DestinationAddress
     * @returns {object} API response
     */
    async manualWithdrawalPrepare(payload) {
		if (!payload?.Token || !payload?.Amount || !payload?.CommissionType || !payload?.CryptoCurrency || !payload?.DestinationAddress) {
			throw new Error('Token, Amount, CommissionType, CryptoCurrency, DestinationAddress are required.');
		}
        const result = await this.post('ManualWithdrawalPrepare', payload);
        this.saveArtifact('manualWithdrawalPrepare', result, 'auto');
        return result;
    }

    /**
     * AUTO-GENERATED (POST /Withdrawal/ManualWithdrawal)
     * @param {object} payload - Object with required fields: Token, PinCode, Id
     * @returns {object} API response
     */
    async manualWithdrawal(payload) {
		if (!payload?.Token || !payload?.PinCode || !payload?.Id) {
			throw new Error('Token, PinCode, Id are required.');
		}
        const result = await this.post('ManualWithdrawal', payload);
        this.saveArtifact('manualWithdrawal', result, 'id_or_name');
        return result;
    }

    /**
     * AUTO-GENERATED (POST /Withdrawal/ManualWithdrawalConfirm)
     * @param {object} payload - Object with required fields: Token, PinCode, Id
     * @returns {object} API response
     */
    async manualWithdrawalConfirm(payload) {
		if (!payload?.Token || !payload?.PinCode || !payload?.Id) {
			throw new Error('Token, PinCode, Id are required.');
		}
        const result = await this.post('ManualWithdrawalConfirm', payload);
        this.saveArtifact('manualWithdrawalConfirm', result, 'id_or_name');
        return result;
    }

    /**
     * Method of cancelling orders during review. (POST /Withdrawal/WithdrawalCancelOrder)
     * @param {object} payload - Request payload (optional or bodyless)
     * @returns {object} API response
     */
    async withdrawalCancelOrder(payload) {
        const result = await this.post('WithdrawalCancelOrder', payload);
        this.saveArtifact('withdrawalCancelOrder', result, 'auto');
        return result;
    }

    /**
     * Method of sending order to payment after aproval. (POST /Withdrawal/WithdrawalSendPayment)
     * @param {object} payload - Request payload (optional or bodyless)
     * @returns {object} API response
     */
    async withdrawalSendPayment(payload) {
        const result = await this.post('WithdrawalSendPayment', payload);
        this.saveArtifact('withdrawalSendPayment', result, 'auto');
        return result;
    }

    /**
     * Method of aproving orders (POST /Withdrawal/WithdrawalApproveOrder)
     * @param {object} payload - Request payload (optional or bodyless)
     * @returns {object} API response
     */
    async withdrawalApproveOrder(payload) {
        const result = await this.post('WithdrawalApproveOrder', payload);
        this.saveArtifact('withdrawalApproveOrder', result, 'auto');
        return result;
    }
}

export default new WithdrawalController();
