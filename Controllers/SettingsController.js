import BaseController from './BaseController.js';

export class SettingsController extends BaseController {

    static CONTROLLER_NAME = 'Settings';

    constructor() {
        super();
    }

    // --- Methods for 2FA and FingerPrint ---

    /**
     * Disables 2FA (POST /Settings/Disable2FA).
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async disable2FA(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('Disable2FA', payload);
        this.saveArtifact('disable2FA', result, 'status');
        return result;
    }

    /**
     * Enables 2FA (POST /Settings/Enable2FA).
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async enable2FA(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('Enable2FA', payload);
        this.saveArtifact('enable2FA', result, 'status');
        return result;
    }

    /**
     * Disables FingerPrint (POST /Settings/DisableFingerPrint).
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async disableFingerPrint(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('DisableFingerPrint', payload);
        this.saveArtifact('disableFingerPrint', result, 'status');
        return result;
    }

    /**
     * Enables FingerPrint (POST /Settings/EnableFingerPrint).
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async enableFingerPrint(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('EnableFingerPrint', payload);
        this.saveArtifact('enableFingerPrint', result, 'status');
        return result;
    }
    
    /**
     * Retrieves current security settings (POST /Settings/GetSecuritySettings).
     * @param {object} payload - Object with Token.
     * @returns {object} API response containing TwoFAEnable and FingerPrintEnable.
     */
    async getSecuritySettings(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('GetSecuritySettings', payload);
        this.saveArtifact('getSecuritySettings', result, 'current');
        return result;
    }
    
    /**
     * Generates a key and code for 2FA setup (POST /Settings/Generate2FA).
     * @param {object} payload - Object with Token.
     * @returns {object} API response containing QrCodeImageUrl and ManualEntrySetupCode.
     */
    async generate2FA(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('Generate2FA', payload);
        this.saveArtifact('generate2FA', result, 'key');
        return result;
    }

    /**
     * Validates the 2FA code (POST /Settings/Validate2FA).
     * @param {object} payload - Object with Code and Token.
     * @returns {object} API response.
     */
    async validate2FA(payload) {
        if (!payload?.Code || !payload.Token) throw new Error('Code and Token are required.');
        const result = await this.post('Validate2FA', payload);
        this.saveArtifact('validate2FA', result, 'check');
        return result;
    }

    // --- Methods for Server, Time, and Telegram Settings ---
    
    /**
     * Retrieves the proxy endpoint and application version (POST /Settings/GetServerSettings).
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async getServerSettings(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('GetServerSettings', payload);
        this.saveArtifact('getServerSettings', result, 'version');
        return result;
    }

    /**
     * Retrieves a list of available TimeZoneInfo (POST /Settings/GetTimeZones).
     * @param {object} payload - Object with Token.
     * @returns {object} API response with a list of TimeZonesInfo.
     */
    async getTimeZones(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('GetTimeZones', payload);
        this.saveArtifact('getTimeZones', result, 'list');
        return result;
    }

    /**
     * Sets the system timezone (POST /Settings/SetTimeZoneInfoId).
     * @param {object} payload - Object with TimeZoneInfoId and Token.
     * @returns {object} API response.
     */
    async setTimeZoneInfoId(payload) {
        if (!payload?.TimeZoneInfoId || !payload.Token) throw new Error('TimeZoneInfoId and Token are required.');
        const result = await this.post('SetTimeZoneInfoId', payload);
        this.saveArtifact('setTimeZoneInfoId', result, payload.TimeZoneInfoId);
        return result;
    }

    /**
     * Sets the timezone for the current user (POST /Settings/SetUserTimeZoneInfoId).
     * @param {object} payload - Object with TimeZoneInfoId and Token.
     * @returns {object} API response.
     */
    async setUserTimeZoneInfoId(payload) {
        if (!payload?.TimeZoneInfoId || !payload.Token) throw new Error('TimeZoneInfoId and Token are required.');
        const result = await this.post('SetUserTimeZoneInfoId', payload);
        this.saveArtifact('setUserTimeZoneInfoId', result, payload.TimeZoneInfoId);
        return result;
    }

    /**
     * Retrieves the established TimeZoneInfo (system) (POST /Settings/GetTimeZoneInfo).
     * @param {object} payload - Object with Token.
     * @returns {object} API response with TimeZone.
     */
    async getTimeZoneInfo(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('GetTimeZoneInfo', payload);
        this.saveArtifact('getTimeZoneInfo', result, 'system');
        return result;
    }

    /**
     * Retrieves the established TimeZoneInfo for the current user (POST /Settings/GetUserTimeZoneInfo).
     * @param {object} payload - Object with Token.
     * @returns {object} API response with TimeZone.
     */
    async getUserTimeZoneInfo(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('GetUserTimeZoneInfo', payload);
        this.saveArtifact('getUserTimeZoneInfo', result, 'user');
        return result;
    }

    /**
     * Retrieves Telegram ChatId (POST /Settings/GetTelegramChatId).
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async getTelegramChatId(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('GetTelegramChatId', payload);
        this.saveArtifact('getTelegramChatId', result, 'id');
        return result;
    }

    /**
     * Sets Telegram ChatId (POST /Settings/SetTelegramChatId).
     * @param {object} payload - Object with ChatId and Token.
     * @returns {object} API response.
     */
    async setTelegramChatId(payload) {
        if (!payload?.ChatId || !payload.Token) throw new Error('ChatId and Token are required.');
        const result = await this.post('SetTelegramChatId', payload);
        this.saveArtifact('setTelegramChatId', result, payload.ChatId);
        return result;
    }

    // --- Methods for AML (Anti-Money Laundering) ---
    
    /**
     * Sets AML and level settings (POST /Settings/SetAmlSettings).
     * @param {object} payload - Object with AmlBlockchainsSettings and Token.
     * @returns {object} API response.
     */
    async setAmlSettings(payload) {
        if (!payload?.AmlBlockchainsSettings || !payload.Token) throw new Error('AmlBlockchainsSettings and Token are required.');
        const result = await this.post('SetAmlSettings', payload);
        this.saveArtifact('setAmlSettings', result, 'update');
        return result;
    }

    /**
     * Retrieves AML and level settings (POST /Settings/GetAmlSettings).
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async getAmlSettings(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('GetAmlSettings', payload);
        this.saveArtifact('getAmlSettings', result, 'current');
        return result;
    }

    // --- General Settings Methods ---
    
    /**
     * Retrieves a list of setting names (POST /Settings/GetSettingsList).
     * @returns {object} API response.
     */
    async getSettingsList() {
        // The request does not require a payload according to Swagger, but we send an empty object for consistency
        const result = await this.post('GetSettingsList', {}); 
        this.saveArtifact('getSettingsList', result, 'names');
        return result;
    }

    /**
     * Retrieves a setting object by name (POST /Settings/Get).
     * @param {object} payload - Object with Name and Token.
     * @returns {object} API response with Setting.
    */
    async get(payload) {
        if (!payload?.Name || !payload.Token) throw new Error('Name and Token are required.');
        const result = await this.post('Get', payload);
        this.saveArtifact('getSetting', result, payload.Name);
        return result;
    }

     /**
     * Sets settings (POST /Settings/Set).
     * @param {object} payload - Object with SettingName, Setting, PinCode, and Token.
     * @returns {object} API response.
     */
    async setSetting(payload) {
        if (!payload?.SettingName || !payload.Setting || !payload.PinCode || !payload.Token) {
            throw new Error('SettingName, Setting, PinCode, and Token are required.');
        }
        const result = await this.post('Set', payload);
        this.saveArtifact('setSetting', result, payload.SettingName);
        return result;
    }

    // --- Methods for Approval Settings ---

    /**
     * Retrieves approval settings (POST /Settings/GetApprovalSettings).
     * @param {object} payload - Object with PinCode and Token.
     * @returns {object} API response.
     */
    async getApprovalSettings(payload) {
        if (!payload?.PinCode || !payload.Token) throw new Error('PinCode and Token are required.');
        const result = await this.post('GetApprovalSettings', payload);
        this.saveArtifact('getApprovalSettings', result, 'current');
        return result;
    }

    /**
     * Sets approval settings (POST /Settings/SetApprovalSettings).
     * @param {object} payload - Object with approval parameters, PinCode, and Token.
     * @returns {object} API response.
     */
    async setApprovalSettings(payload) {
        if (!payload?.PinCode || !payload.Token) throw new Error('PinCode and Token are required.');
        // Additional check for key fields from the example
        if (typeof payload.Enabled !== 'boolean' || !payload.StartTimeAllowedWithoutApproval || !payload.EndTimeAllowedWithoutApproval) {
             throw new Error('Enabled, Time, Amount, Cache Lifetime, PinCode, and Token are required.');
        }
        const result = await this.post('SetApprovalSettings', payload);
        this.saveArtifact('setApprovalSettings', result, 'update');
        return result;
    }
    
    /**
     * Retrieves Wallet Approval Settings (POST /Settings/GetWalletApprovalSettings).
     * @param {object} payload - Object with MerchantId and Token.
     * @returns {object} API response.
     */
    async getWalletApprovalSettings(payload) {
        if (typeof payload?.MerchantId !== 'number' || !payload.Token) throw new Error('MerchantId (number) and Token are required.');
        const result = await this.post('GetWalletApprovalSettings', payload);
        this.saveArtifact('getWalletApprovalSettings', result, payload.MerchantId);
        return result;
    }

    /**
     * Sets Wallet Approval Settings (POST /Settings/SetWalletApprovalSettings).
     * @param {object} payload - Object with MerchantId, approval parameters, PinCode, and Token.
     * @returns {object} API response.
     */
    async setWalletApprovalSettings(payload) {
        if (typeof payload?.MerchantId !== 'number' || !payload.PinCode || !payload.Token) {
            throw new Error('MerchantId (number), PinCode, and Token are required.');
        }
        // Additional check for key fields from the example
        if (typeof payload.Enabled !== 'boolean' || !payload.StartTimeAllowedWithoutApproval || !payload.EndTimeAllowedWithoutApproval) {
            throw new Error('Enabled, Time, and Amount By Usd are required.');
        }
        const result = await this.post('SetWalletApprovalSettings', payload);
        this.saveArtifact('setWalletApprovalSettings', result, payload.MerchantId);
        return result;
    }

    // --- Methods for Billing ---

    /**
     * Retrieves billing settings (POST /Settings/GetBillingSettings).
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async getBillingSettings(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('GetBillingSettings', payload);
        this.saveArtifact('getBillingSettings', result, 'current');
        return result;
    }

    /**
     * Sets billing settings (POST /Settings/SetBillingSettings).
     * @param {object} payload - Object with AlarmBalance and Token.
     * @returns {object} API response.
     */
    async setBillingSettings(payload) {
        if (typeof payload?.AlarmBalance !== 'number' || !payload.Token) throw new Error('AlarmBalance (number) and Token are required.');
        const result = await this.post('SetBillingSettings', payload);
        this.saveArtifact('setBillingSettings', result, 'update');
        return result;
    }
}

export default new SettingsController();