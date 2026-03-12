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
    * Восстанавливает кошелёк из бэкапа (POST /WalletBackup/RestoreWallet).
    * Примечание: Swagger указывает, что метод принимает multipart/form-data (файлы).
    * @param {object} payload - Объект с File, RootKey, PinCode и Token.
    * @returns {object} Ответ API.
    */
    async restoreWallet(payload) {
        if (!payload?.File || !payload?.RootKey || !payload?.PinCode || !payload?.Token) {
            throw new Error('File, RootKey, PinCode and Token are required.');
        }

        // Отправляем multipart/form-data, чтобы файлы ушли как бинарные поля.
        const result = await this.postForm('RestoreWallet', payload);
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
