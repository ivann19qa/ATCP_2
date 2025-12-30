import BaseController from './BaseController.js';

export class RegistrationController extends BaseController {

    static CONTROLLER_NAME = 'Registration';

    constructor() {
        super();
    }

    // ------------------- Registration -------------------

    /**
     * Starts the registration process (POST /Registration/StartRegistration).
     * @param {object} payload - Empty object or options.
     * @returns {object} API response.
     */
    async startRegistration(payload = {}) {
        const result = await this.post('StartRegistration', payload);
        this.saveArtifact('startRegistration', result, 'registration_start');
        return result;
    }

    /**
     * Finishes the registration (POST /Registration/FinishRegistration).
     * @param {object} payload - Object with FingerPrint and Token.
     * @returns {object} API response.
     */
    async finishRegistration(payload) {
        if (!payload || !payload.FingerPrint || !payload.Token) {
            throw new Error('Payload must contain FingerPrint and Token.');
        }
        const result = await this.post('FinishRegistration', payload);
        this.saveArtifact('finishRegistration', result, 'registration_finish');
        return result;
    }

    /**
     * Starts email confirmation, sends code (POST /Registration/StartEmailConfirmation).
     * @param {object} payload - Object with Email and Language.
     * @returns {object} API response.
     */
    async startEmailConfirmation(payload) {
        if (!payload || !payload.Email || !payload.Language) {
            throw new Error('Payload must contain Email and Language.');
        }
        // Simplified implementation via this.post
        const result = await this.post('StartEmailConfirmation', payload);
        this.saveArtifact('startEmailConfirmation', result, payload.Email);
        return result;
    }

    /**
     * Enters the license key (POST /Registration/EnterLicenseKey).
     * @param {object} payload - Object with the LicenseKey field.
     * @returns {object} API response.
     */
    async enterLicenseKey(payload) {
        if (!payload || !payload.LicenseKey) {
            throw new Error('Payload must contain LicenseKey.');
        }
        const result = await this.post('EnterLicenseKey', payload);
        this.saveArtifact('enterLicenseKey', result, 'license_key');
        return result;
    }

    /**
     * Confirms email using the code (POST /Registration/ConfirmEmail).
     * @param {object} payload - Object with Email and ConfirmationCode.
     * @returns {object} API response.
     */
    async confirmEmail(payload) {
        if (!payload || !payload.Email || !payload.ConfirmationCode) {
            throw new Error('Payload must contain Email and ConfirmationCode.');
        }
        const result = await this.post('ConfirmEmail', payload);
        this.saveArtifact('confirmEmail', result, 'email_confirm');
        return result;
    }

    /**
     * Generates an authentication key (POST /Registration/GenerateAuthKey).
     * @param {object} payload - Object with PinCode and Email.
     * @returns {object} API response.
     */
    async generateAuthKey(payload) {
        if (!payload || !payload.PinCode || !payload.Email) {
            throw new Error('Payload must contain PinCode and Email.');
        }
        const result = await this.post('GenerateAuthKey', payload);
        this.saveArtifact('generateAuthKey', result, 'auth_key');
        return result;
    }

    /**
     * Validates the authentication key (POST /Registration/ValidateAuthKey). Requires multipart/form-data.
     * @param {object} payload - Object with Email, PinCode, and File.
     * @returns {object} API response.
     */
    async validateAuthKey(payload) {
        if (!payload || !payload.Email || !payload.PinCode || !payload.File) {
            throw new Error('Payload must contain Email, PinCode, and File.');
        }
        const result = await this.post('ValidateAuthKey', payload);
        this.saveArtifact('validateAuthKey', result, 'auth_validate');
        return result;
    }

    /**
     * Generates a mnemonic phrase (POST /Registration/GenerateMnemonic).
     * @param {object} payload - Object with the Token field.
     * @returns {object} API response with the mnemonic.
     */
    async generateMnemonic(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Payload must contain Token.');
        }
        const result = await this.post('GenerateMnemonic', payload);
        this.saveArtifact('generateMnemonic', result, 'mnemonic');
        return result;
    }

    /**
     * Verifies the mnemonic phrase and saves keys (POST /Registration/ValidateMnemonic).
     * @param {object} payload - Object with Mnemonic (array of strings) and Token fields.
     * @returns {object} API response.
     */
    async validateMnemonic(payload) {
        if (!payload || !Array.isArray(payload.Mnemonic) || payload.Mnemonic.length === 0 || !payload.Token) {
            throw new Error('Payload must contain Mnemonic (array of strings) and Token.');
        }
        const result = await this.post('ValidateMnemonic', payload);
        this.saveArtifact('validateMnemonic', result, 'mnemonic_validate');
        return result;
    }

    // ------------------- Address Recovery -------------------

    /**
     * Starts address recovery using a mnemonic phrase (POST /Registration/StartAddressRecovery).
     * @param {object} payload - Object with Token and Mnemonic.
     * @returns {object} API response.
     */
    async startAddressRecovery(payload) {
        if (!payload || !payload.Token || !payload.Mnemonic) {
            throw new Error('Payload must contain Token and Mnemonic.');
        }
        const result = await this.post('StartAddressRecovery', payload);
        this.saveArtifact('startAddressRecovery', result, 'recovery_start');
        return result;
    }

    /**
     * Confirms recovered addresses from the mnemonic phrase (POST /Registration/ConfirmRecoveredAddresses).
     * @param {object} payload - Object with the Token field.
     * @returns {object} API response confirming recovered addresses.
     */
    async confirmRecoveredAddresses(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Payload must contain Token.');
        }
        const result = await this.post('ConfirmRecoveredAddresses', payload);
        this.saveArtifact('confirmRecoveredAddresses', result, 'recovery_confirm');
        return result;
    }

    /**
     * Cancels the address recovery process (POST /Registration/CancelAddressRecovery).
     * @param {object} payload - Object with the Token field.
     * @returns {object} API response.
     */
    async cancelAddressRecovery(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Payload must contain Token.');
        }
        const result = await this.post('CancelAddressRecovery', payload);
        this.saveArtifact('cancelAddressRecovery', result, 'recovery_cancel');
        return result;
    }

    /**
     * Retrieves the address recovery result (POST /Registration/GetRecoveryResult).
     * @param {object} payload - Object with the Token field.
     * @returns {object} API response.
     */
    async getRecoveryResult(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Payload must contain Token.');
        }
        const result = await this.post('GetRecoveryResult', payload);
        this.saveArtifact('getRecoveryResult', result, 'recovery_result');
        return result;
    }

    /**
     * Retrieves the recovered addresses (POST /Registration/GetRecoveredAddresses).
     * @param {object} payload - Object with the Token field (and optionally, Currency).
     * @returns {object} API response.
     */
    async getRecoveredAddresses(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Payload must contain Token.');
        }
        const result = await this.post('GetRecoveredAddresses', payload);
        this.saveArtifact('getRecoveredAddresses', result, 'recovered_addresses');
        return result;
    }

    /**
     * Exports recovered addresses to Excel (POST /Registration/ExportRecoveredAddresses).
     * @param {object} payload - Object with the Token field.
     * @returns {object} API response.
     */
    async exportRecoveredAddresses(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Payload must contain Token.');
        }
        const result = await this.post('ExportRecoveredAddresses', payload);
        this.saveArtifact('exportRecoveredAddresses', result, 'export_addresses');
        return result;
    }

    // ------------------- Security Settings and Other -------------------

    /**
     * Generates a key and code for 2FA (POST /Registration/Generate2FA).
     * @param {object} payload - Object with the Token field (optional).
     * @returns {object} API response with QR code and manual entry code.
     */
    async generate2FA(payload = {}) {
        const result = await this.post('Generate2FA', payload);
        this.saveArtifact('generate2FA', result, '2fa');
        return result;
    }
    
    /**
     * Validates the 2FA code (POST /Registration/Validate2FA).
     * @param {object} payload - Object with Code and Token fields.
     * @returns {object} API response.
     */
    async validate2FA(payload) {
        if (!payload || !payload.Code || !payload.Token) {
            throw new Error('Payload must contain Code and Token.');
        }
        const result = await this.post('Validate2FA', payload);
        this.saveArtifact('validate2FA', result, '2fa_validate');
        return result;
    }

    /**
     * Sets security settings (POST /Registration/ConfigureSecurity).
     * @param {object} payload - Object with Token and security options (TwoFAEnable, FingerPrintEnable).
     * @returns {object} API response.
     */
    async configureSecurity(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Payload must contain Token.');
        }
        const result = await this.post('ConfigureSecurity', payload);
        this.saveArtifact('configureSecurity', result, 'security_configure');
        return result;
    }

    /**
     * Retrieves current security settings (POST /Registration/GetSecuritySettings).
     * @param {object} payload - Object with the Token field (optional).
     * @returns {object} API response.
     */
    async getSecuritySettings(payload = {}) {
        const result = await this.post('GetSecuritySettings', payload);
        this.saveArtifact('getSecuritySettings', result, 'security_settings');
        return result;
    }

    /**
     * Returns a URL for DropBox account access (POST /Registration/GetStorageAuthUrl).
     * @param {object} payload - Object with the Token field (optional).
     * @returns {object} API response containing AuthUrl.
     */
    async getStorageAuthUrl(payload = {}) {
        const result = await this.post('GetStorageAuthUrl', payload);
        this.saveArtifact('getStorageAuthUrl', result, 'storage_auth');
        return result;
    }

    /**
     * Retrieves server settings (POST /Registration/GetServerSettings).
     * @param {object} payload - Object with the Token field (optional).
     * @returns {object} API response.
     */
    async getServerSettings(payload = {}) {
        const result = await this.post('GetServerSettings', payload);
        this.saveArtifact('getServerSettings', result, 'server_settings');
        return result;
    }
}

export default new RegistrationController();