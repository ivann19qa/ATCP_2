import BaseController from './BaseController.js';

class AddressController extends BaseController {

    static CONTROLLER_NAME = 'Address';

    constructor() {
        super();
    }

    /**
     * Создание нового адреса (POST /Address/New).
     * @param {object} payload - Объект с MerchantId, Currency и Token.
     * @returns {object} Ответ API.
     */
    async create(payload) {
        if (!payload?.MerchantId || !payload?.Currency) throw new Error('MerchantId и Currency обязательны.');
        const result = await this.post('New', payload);
        this.saveArtifact('create', result, result?.Id ?? 'result');
        return result;
    }

    /**
     * Подготовка данных для массового создания адресов (POST /Address/BulkNewAdressesPrepare).
     * @param {object} payload - Объект с Addresses (массив) и Token.
     * @returns {object} Ответ API с результатами валидации.
     */
    async bulkNewAddressesPrepare(payload) {
        if (!payload?.Addresses) throw new Error('Addresses (массив) обязателен.');
        const result = await this.post('BulkNewAdressesPrepare', payload);
        this.saveArtifact('bulkNewAddressesPrepare', result, 'list');
        return result;
    }

    /**
     * Запуск массового создания адресов по Id подготовленной операции (POST /Address/BulkNewAdresses).
     * @param {object} payload - Объект с Id, PinCode и Token.
     * @returns {object} Ответ API.
     */
    async bulkNewAddresses(payload) {
        if (!payload?.Id) throw new Error('Id подготовленной операции обязателен.');
        const result = await this.post('BulkNewAdresses', payload);
        this.saveArtifact('bulkNewAddresses', result, payload.Id);
        return result;
    }

    /**
     * Активация адреса (POST /Address/ActivateAddress).
     * @param {object} payload - Объект с Id, PinCode и Token.
     * @returns {object} Ответ API.
     */
    async activateAddress(payload) {
        if (!payload?.Id) throw new Error('Id адреса обязателен.');
        const result = await this.post('ActivateAddress', payload);
        this.saveArtifact('activateAddress', result, payload.Id);
        return result;
    }

    /**
     * Обновление описания адреса (POST /Address/UpdateDescription).
     * @param {object} payload - Объект с Id, Description и Token.
     * @returns {object} Ответ API.
     */
    async updateDescription(payload) {
        if (!payload?.Id) throw new Error('Id адреса обязателен.');
        const result = await this.post('UpdateDescription', payload);
        this.saveArtifact('updateDescription', result, payload.Id);
        return result;
    }

    /**
     * Установка видимости адреса (скрыть/показать) (POST /Address/UpdateVisibility).
     * @param {object} payload - Объект с Id, IsHidden (boolean) и Token.
     * @returns {object} Ответ API.
     */
    async updateVisibility(payload) {
        if (!payload?.Id || typeof payload.IsHidden !== 'boolean') {
            throw new Error('Id и IsHidden (boolean) обязательны.');
        }
        const result = await this.post('UpdateVisibility', payload);
        this.saveArtifact('updateVisibility', result, payload.Id);
        return result;
    }

    /**
     * Получение данных крипто-адреса (POST /Address/GetAddress).
     * @param {object} payload - Объект с ExternalId, Currency, New и другими фильтрами.
     * @returns {object} Ответ API.
     */
    async getAddress(payload) {
        const result = await this.post('GetAddress', payload);
        this.saveArtifact('getAddress', result, payload.ExternalId || 'single');
        return result;
    }

    /**
     * Получение не-карантинных адресов с пагинацией (POST /Address/GetAddresses).
     * @param {object} payload - Объект с фильтрами, пагинацией и Token.
     * @returns {object} Ответ API со списком адресов.
     */
    async getAddresses(payload) {
        const result = await this.post('GetAddresses', payload);
        this.saveArtifact('getAddressesList', result, 'nonQuarantine');
        return result;
    }

    /**
     * Получение адресов с фильтрацией по мерчантам, валютам и датам (POST /Address/AddressesView).
     * @param {object} payload - Объект с MerchantIds, CurrencyIds, FromDate, ToDate и т.д.
     * @returns {object} Ответ API со списком адресов.
     */
    async addressesView(payload) {
        const result = await this.post('AddressesView', payload);
        this.saveArtifact('addressesView', result, 'filtered');
        return result;
    }
    
    /**
     * Получение данных крипто-адресов одного мерчанта (POST /Address/MerchantView).
     * @param {object} payload - Объект с MerchantId и параметрами фильтрации/пагинации.
     * @returns {object} Ответ API со списком адресов.
     */
    async merchantView(payload) {
        if (!payload?.MerchantId) throw new Error('MerchantId обязателен.');
        const result = await this.post('MerchantView', payload);
        this.saveArtifact('merchantView', result, payload.MerchantId);
        return result;
    }

    /**
     * Получение адресов на карантине с пагинацией (POST /Address/GetAddressesOnQuarantine).
     * @param {object} payload - Объект с фильтрами, пагинацией и Token.
     * @returns {object} Ответ API со списком адресов.
     */
    async getAddressesOnQuarantine(payload) {
        const result = await this.post('GetAddressesOnQuarantine', payload);
        this.saveArtifact('getAddressesQuarantine', result, 'quarantine');
        return result;
    }

    /**
     * Получение неизрасходованных балансов на адресах (POST /Address/GetUnspentAddresses).
     * @param {object} payload - Объект с Currency, MerchantIds, IsGasStation и Token.
     * @returns {object} Ответ API.
     */
    async getUnspentAddresses(payload) {
        const result = await this.post('GetUnspentAddresses', payload);
        this.saveArtifact('getUnspentAddresses', result, payload.Currency || 'unspent');
        return result;
    }

    /**
     * Экспорт адресов в файл (POST /Address/AddressesExport).
     * @param {object} payload - Объект с фильтрами даты, CurrencyIds, MerchantIds и Token.
     * @returns {object} Ответ API.
     */
    async addressesExport(payload) {
        const result = await this.post('AddressesExport', payload);
        this.saveArtifact('addressesExport', result, 'file');
        return result;
    }

    /**
     * Получение списка последних операций по массовому созданию адресов (POST /Address/BulkNewAddressesRecentList).
     * @param {object} payload - Объект с Token.
     * @returns {object} Ответ API со списком последних операций.
     */
    async bulkNewAddressesRecentList(payload) {
        const result = await this.post('BulkNewAddressesRecentList', payload);
        this.saveArtifact('bulkNewAddressesRecentList', result, 'list');
        return result;
    }

    /**
     * Получение лога последней массовой операции (POST /Address/BulkNewAddressesRecentLog).
     * @param {object} payload - Объект с RecentName и Token.
     * @returns {object} Ответ API (предположительно, строковый лог).
     */
    async bulkNewAddressesRecentLog(payload) {
        if (!payload?.RecentName) throw new Error('RecentName обязателен.');
        const result = await this.post('BulkNewAddressesRecentLog', payload);
        this.saveArtifact('bulkNewAddressesRecentLog', result, payload.RecentName);
        return result;
    }

    /**
     * AUTO-GENERATED FROM SWAGGER
     */
    async calculateAddressActivation(payload = {}, token = null) {
        const result = await this.post('CalculateAddressActivation', payload, token);
        this.saveArtifact('calculateAddressActivation', result, 'auto');
        return result;
    }

    /**
     * Get light version of crypto address data with minimal sorting/filtering options.
     */
    async getAddressesLight(payload = {}, token = null) {
        const result = await this.post('GetAddressesLight', payload, token);
        this.saveArtifact('getAddressesLight', result, 'auto');
        return result;
    }
}

export default new AddressController();