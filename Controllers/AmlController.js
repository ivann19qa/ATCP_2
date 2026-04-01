import BaseController from './BaseController.js';

export class AmlController extends BaseController {

    static CONTROLLER_NAME = 'Aml';

    constructor() {
        super();
    }

    /**
     * Проверяет риски адресов (POST /Aml/Check).
     * @param {object} payload - Объект с Addresses, AddressBlockchainPairs, PinCode и Token.
     * @returns {object} Ответ API с результатами проверки.
     */
    async check(payload) {
        if (!payload?.Token) {
            throw new Error('Token обязателен.');
        }

        const result = await this.post('Check', payload);
        this.saveArtifact('checkAml', result, 'check');
        return result;
    }

    /**
     * Отменяет проверку рисков адресов (POST /Aml/Cancel).
     * @param {object} payload - Объект с Addresses (необязательно), AddressBlockchainPairs, PinCode и Token.
     * @returns {object} Ответ API.
     */
    async cancel(payload) {
        if (!payload?.Token) {
            throw new Error('Token обязателен.');
        }

        const result = await this.post('Cancel', payload);
        this.saveArtifact('cancelAml', result, 'cancel');
        return result;
    }

    /**
     * Получает AML-рейтинг адреса (POST /Aml/GetAddressAml).
     * @param {object} payload - Объект с Address, Currency и Token.
     * @returns {object} Ответ API с AML-данными адреса.
     */
    async getAddressAml(payload) {
        if (!payload?.Address || !payload?.Currency || !payload?.Token) {
            throw new Error('Address, Currency и Token обязательны.');
        }

        const result = await this.post('GetAddressAml', payload);
        this.saveArtifact('getAddressAml', result, payload.Address);
        return result;
    }

    /**
     * Получает историю AML-проверок (POST /Aml/History).
     * @param {object} payload - Объект с FromDate, ToDate и Token.
     * @returns {object} Ответ API с историей AML-проверок.
     */
    async history(payload) {
        if (!payload?.Token) {
            throw new Error('Token обязателен.');
        }

        const result = await this.post('History', payload);
        this.saveArtifact('amlHistory', result, 'history');
        return result;
    }

    /**
     * Получает Excel-отчет по AML-проверкам (POST /Aml/AMLChecksReport).
     * @param {object} payload - Объект с FromDate, ToDate, Format и Token.
     * @returns {object} Ответ API с отчетом.
     */
    async amlChecksReport(payload) {
        if (!payload?.Token) {
            throw new Error('Token обязателен.');
        }

        const result = await this.post('AMLChecksReport', payload);
        this.saveArtifact('amlChecksReport', result, 'report');
        return result;
    }

    /**
     * Получает детальную информацию о рисках адреса (POST /Aml/AddressAmlDetails).
     * @param {object} payload - Объект с Address, Currency и Token.
     * @returns {object} Ответ API с деталями AML-проверки адреса.
     */
    async addressAmlDetails(payload) {
        if (!payload?.Address || !payload?.Currency || !payload?.Token) {
            throw new Error('Address, Currency и Token обязательны.');
        }

        const result = await this.post('AddressAmlDetails', payload);
        this.saveArtifact('addressAmlDetails', result, payload.Address);
        return result;
    }

    /**
     * Получает детали AML-проверки по Id (POST /Aml/AmlCheckDetails).
     * @param {object} payload - Объект с Id и Token.
     * @returns {object} Ответ API с деталями AML-проверки.
     */
    async amlCheckDetails(payload) {
        if (!payload?.Id || !payload?.Token) {
            throw new Error('Id и Token обязательны.');
        }

        const result = await this.post('AmlCheckDetails', payload);
        this.saveArtifact('amlCheckDetails', result, payload.Id);
        return result;
    }

    /**
     * Получает статусы AML-проверки адресов (POST /Aml/AmlCheckAddressesStatuses).
     * @param {object} payload - Объект с Addresses, AddressBlockchainPairs и Token.
     * @returns {object} Ответ API со статусами AML-проверок.
     */
    async amlCheckAddressesStatuses(payload) {
        if (!payload?.Token) {
            throw new Error('Token обязателен.');
        }

        const result = await this.post('AmlCheckAddressesStatuses', payload);
        this.saveArtifact('amlCheckAddressesStatuses', result, 'statuses');
        return result;
    }

    /**
     * Checking list of addresses for restricted status (AML) (POST /Aml/CheckAddressesRestricted)
     * @param {object} payload - Object with required fields: Token
     * @returns {object} API response
     */
    async checkAddressesRestricted(payload) {
		if (!payload?.Token) {
			throw new Error('Token is required.');
		}
        const result = await this.post('CheckAddressesRestricted', payload);
        this.saveArtifact('checkAddressesRestricted', result, 'auto');
        return result;
    }
}

export default new AmlController();
