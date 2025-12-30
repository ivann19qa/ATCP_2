import BaseController from './BaseController.js';

export class WalletBackupController extends BaseController {

    static CONTROLLER_NAME = 'WalletBackup';

    constructor() {
        super();
    }

    /**
     * Retrieves wallet backup settings (POST /WalletBackup/GetSettings).
     * @param {object} payload - Object with Token.
     * @returns {object} API response.
     */
    async getSettings(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('GetSettings', payload);
        this.saveArtifact('getSettings', result, 'current');
        return result;
    }

    /**
     * Sets wallet backup settings (POST /WalletBackup/SetSettings).
     * @param {object} payload - Object with EnableBackup (boolean) and Token.
     * @returns {object} API response.
     */
    async setSettings(payload) {
        if (typeof payload?.EnableBackup !== 'boolean' || !payload.Token) {
            throw new Error('EnableBackup (boolean) and Token are required.');
        }
        const result = await this.post('SetSettings', payload);
        this.saveArtifact('setSettings', result, payload.EnableBackup ? 'enabled' : 'disabled');
        return result;
    }

    /**
     * Returns the link to access the DropBox account (POST /WalletBackup/GetStorageAuthUrl).
     * @param {object} payload - Object with Token.
     * @returns {object} API response containing AuthUrl.
     */
    async getStorageAuthUrl(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('GetStorageAuthUrl', payload);
        this.saveArtifact('getStorageAuthUrl', result, 'link');
        return result;
    }

    /**
     * Returns information about the last backup (POST /WalletBackup/GetLastBackupInfo).
     * @param {object} payload - Object with Token.
     * @returns {object} API response containing the last backup date.
     */
    async getLastBackupInfo(payload) {
        if (!payload?.Token) throw new Error('Token is required.');
        const result = await this.post('GetLastBackupInfo', payload);
        this.saveArtifact('getLastBackupInfo', result, 'info');
        return result;
    }

    /**
     * Restores the wallet from a backup (POST /WalletBackup/RestoreWallet).
     * NOTE: Swagger indicates that this method accepts multipart/form-data (files).
     * 'this.post()' may need modification for correct file handling.
     * @param {object} payload - Object with PinCode and Token. Requires Backup file and Root admin key file.
     * @returns {object} API response.
     */
    async restoreWallet(payload) {
        if (!payload?.PinCode || !payload.Token) {
            throw new Error('PinCode and Token are required. Backup file and Root admin key file are also required.');
        }

        const result = await this.post('RestoreWallet', payload); 
        
        this.saveArtifact('restoreWallet', result, 'start');
        return result;
    }

    /**
     * Cancels the wallet restoration process (POST /WalletBackup/CancelRestoreWallet).
     * @returns {object} API response.
     */
    async cancelRestoreWallet() {
        const result = await this.post('CancelRestoreWallet', {});
        this.saveArtifact('cancelRestoreWallet', result, 'cancel');
        return result;
    }
}

export default new WalletBackupController();