import BaseController from './BaseController.js';

export class AuthController extends BaseController {

    /**
     * @type {string} Указывает, что это контроллер Auth.
     * Важно для BaseController, чтобы он знал, куда отправлять запросы и как обрабатывать токен.
     */
    static CONTROLLER_NAME = 'Auth';

    constructor() { 
        super();
    }

    // =========================================================================
    // 1. /Auth/CreateAuthToken
    // Создание токена авторизации (особый случай: multipart/form-data)
    // ВНИМАНИЕ: BaseController.post не поддерживает multipart/form-data по умолчанию.
    // Если вам нужен именно multipart, вам потребуется создать отдельный метод postMultipart.
    // Пока что я реализую его как обычный POST с JSON, предполагая, что API также принимает JSON.
    // =========================================================================
    /**
     * Создает токен авторизации.
     * @param {object} payload - Объект, содержащий Email, File (или данные для него) и PinCode.
     * @param {string} email - Email пользователя.
     * @param {string} pinCode - PIN-код пользователя.
     * @param {string} [fileData] - Строковое представление данных файла (если используется JSON-эквивалент).
     * @returns {object} Ответ API с Token.
     */
    async createAuthToken(email, pinCode, fileData = null) {
        if (!email || !pinCode) {
            throw new Error('Email и PinCode обязательны для createAuthToken.');
        }
        
        const payload = { 
            Email: email, 
            PinCode: pinCode,
            File: fileData // В случае JSON
        };

        const result = await this.post('CreateAuthToken', payload, null); // Токен не нужен для создания!
        this.saveArtifact('createAuthToken', result, email);
        return result;
    }

    // =========================================================================
    // 2. /Auth/Generate2FA
    // =========================================================================
    /**
     * Генерирует ключ и код для 2FA.
     * @param {object} payload - Объект, содержащий Token.
     * @returns {object} Ответ API с QrCodeImageUrl и ManualEntrySetupCode.
     */
    async generate2FA(payload) {
        if (!payload?.Token) throw new Error('Token обязателен для Generate2FA.');
        const result = await this.post('Generate2FA', payload);
        this.saveArtifact('generate2FA', result, 'setup');
        return result;
    }

    // =========================================================================
    // 3. /Auth/Validate2FA
    // =========================================================================
    /**
     * Валидирует 2FA.
     * @param {object} payload - Объект, содержащий Code (код 2FA) и Token.
     * @returns {object} Ответ API.
     */
    async validate2FA(payload) {
        if (!payload?.Code || !payload?.Token) throw new Error('Code и Token обязательны для Validate2FA.');
        const result = await this.post('Validate2FA', payload);
        this.saveArtifact('validate2FA', result, 'check');
        return result;
    }

    // =========================================================================
    // 4. /Auth/Login
    // =========================================================================
    /**
     * Авторизация (вход).
     * @param {object} payload - Объект, содержащий Token, FingerPrint (опционально) и TwoFACode (опционально).
     * @returns {object} Ответ API.
     */
    async login(payload) {
        if (!payload?.Token) throw new Error('Token обязателен для Login.');
        const result = await this.post('Login', payload);
        this.saveArtifact('login', result, 'attempt');
        return result;
    }

    // =========================================================================
    // 5. /Auth/LoginConfig
    // =========================================================================
    /**
     * Получает конфигурацию авторизации.
     * @param {object} payload - Объект, содержащий Token и FingerPrint (опционально).
     * @returns {object} Ответ API с настройками 2FA/FingerPrint.
     */
    async loginConfig(payload) {
        if (!payload?.Token) throw new Error('Token обязателен для LoginConfig.');
        const result = await this.post('LoginConfig', payload);
        this.saveArtifact('loginConfig', result, 'status');
        return result;
    }
    
    // =========================================================================
    // 6. /Auth/UserDeviceList
    // =========================================================================
    /**
     * Получает список устройств пользователя (для FingerPrint).
     * @param {object} payload - Объект, содержащий Token.
     * @returns {object} Ответ API со списком UserDevices.
     */
    async getUserDeviceList(payload) {
        if (!payload?.Token) throw new Error('Token обязателен для UserDeviceList.');
        const result = await this.post('UserDeviceList', payload);
        this.saveArtifact('userDeviceList', result, 'list');
        return result;
    }

    // =========================================================================
    // 7. /Auth/AddUserDevice
    // =========================================================================
    /**
     * Добавляет устройство пользователя и отправляет Email с кодом верификации (FingerPrint).
     * @param {object} payload - Объект, содержащий FingerPrint, Browser, OS, Language и Token.
     * @returns {object} Ответ API с IsAuthorized.
     */
    async addUserDevice(payload) {
        if (!payload?.FingerPrint || !payload?.Token) throw new Error('FingerPrint и Token обязательны для AddUserDevice.');
        const result = await this.post('AddUserDevice', payload);
        this.saveArtifact('addUserDevice', result, payload.FingerPrint);
        return result;
    }

    // =========================================================================
    // 8. /Auth/ValidateUserDevice
    // =========================================================================
    /**
     * Валидация устройства пользователя с помощью кода из Email (FingerPrint).
     * @param {object} payload - Объект, содержащий FingerPrint, ValidateCode и Token.
     * @returns {object} Ответ API.
     */
    async validateUserDevice(payload) {
        if (!payload?.FingerPrint || !payload?.ValidateCode || !payload?.Token) throw new Error('FingerPrint, ValidateCode и Token обязательны для ValidateUserDevice.');
        const result = await this.post('ValidateUserDevice', payload);
        this.saveArtifact('validateUserDevice', result, payload.FingerPrint);
        return result;
    }

    // =========================================================================
    // 9. /Auth/EnableUserDevice
    // =========================================================================
    /**
     * Включает устройство пользователя (FingerPrint).
     * @param {object} payload - Объект, содержащий FingerPrint и Token.
     * @returns {object} Ответ API.
     */
    async enableUserDevice(payload) {
        if (!payload?.FingerPrint || !payload?.Token) throw new Error('FingerPrint и Token обязательны для EnableUserDevice.');
        const result = await this.post('EnableUserDevice', payload);
        this.saveArtifact('enableUserDevice', result, payload.FingerPrint);
        return result;
    }

    // =========================================================================
    // 10. /Auth/DisableUserDevice
    // =========================================================================
    /**
     * Выключает устройство пользователя (FingerPrint).
     * @param {object} payload - Объект, содержащий FingerPrint и Token.
     * @returns {object} Ответ API.
     */
    async disableUserDevice(payload) {
        if (!payload?.FingerPrint || !payload?.Token) throw new Error('FingerPrint и Token обязательны для DisableUserDevice.');
        const result = await this.post('DisableUserDevice', payload);
        this.saveArtifact('disableUserDevice', result, payload.FingerPrint);
        return result;
    }

    // =========================================================================
    // 11. /Auth/DeleteUserDevice
    // =========================================================================
    /**
     * Удаляет устройство пользователя (FingerPrint).
     * @param {object} payload - Объект, содержащий FingerPrint и Token.
     * @returns {object} Ответ API.
     */
    async deleteUserDevice(payload) {
        if (!payload?.FingerPrint || !payload?.Token) throw new Error('FingerPrint и Token обязательны для DeleteUserDevice.');
        const result = await this.post('DeleteUserDevice', payload);
        this.saveArtifact('deleteUserDevice', result, payload.FingerPrint);
        return result;
    }

    // =========================================================================
    // 12. /Auth/GetPayWalletDebtDetails
    // =========================================================================
    /**
     * Получает детали задолженности по кошельку.
     * @param {object} payload - Объект, содержащий Currency.
     * @returns {object} Ответ API.
     */
    async getPayWalletDebtDetails(payload) {
        if (!payload?.Currency) throw new Error('Currency обязательна для GetPayWalletDebtDetails.');
        // Токен здесь не упоминается, но BaseController добавит его автоматически из сессии.
        const result = await this.post('GetPayWalletDebtDetails', payload); 
        this.saveArtifact('getDebtDetails', result, payload.Currency);
        return result;
    }

    // =========================================================================
    // 13. /Auth/IsBlockedWallet
    // =========================================================================
    /**
     * Проверяет, заблокирован ли кошелек.
     * @returns {object} Ответ API с полем Blocked.
     */
    async isBlockedWallet() {
        // Запрос не требует Payload, но BaseController добавит PinCode и Token, если они есть.
        const result = await this.post('IsBlockedWallet', {}); 
        this.saveArtifact('isBlockedWallet', result, 'status');
        return result;
    }
}

export default new AuthController();