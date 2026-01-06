import BaseController from './BaseController.js';

export class ActivityEventController extends BaseController {

    static CONTROLLER_NAME = 'ActivityEvent';

    constructor() {
        super();
    }

    /**
     * Получает список событий активности (POST /ActivityEvent/Get).
     * @param {object} payload - Объект с фильтрами и Token.
     * @returns {object} Ответ API со списком событий.
     */
    async get(payload) {
        if (!payload?.Token) {
            throw new Error('Payload с полем Token обязателен.');
        }

        const result = await this.post('Get', payload);
        this.saveArtifact('getActivityEvents', result, 'list');
        return result;
    }

    /**
     * Получает детали конкретного события активности (POST /ActivityEvent/GetEvent).
     * @param {object} payload - Объект с EventId и Token.
     * @returns {object} Ответ API с деталями события.
     */
    async getEvent(payload) {
        if (!payload?.EventId || !payload?.Token) {
            throw new Error('EventId и Token обязательны.');
        }

        const result = await this.post('GetEvent', payload);
        this.saveArtifact('getEventDetails', result, payload.EventId);
        return result;
    }

    /**
     * Получает список типов событий активности (POST /ActivityEvent/GetTypes).
     * @param {object} payload - Объект с Token.
     * @returns {object} Ответ API со списком типов событий.
     */
    async getTypes(payload) {
        if (!payload?.Token) {
            throw new Error('Token обязателен.');
        }

        const result = await this.post('GetTypes', payload);
        this.saveArtifact('getEventTypes', result, 'types');
        return result;
    }

    /**
     * Экспортирует события активности (POST /ActivityEvent/Export).
     * @param {object} payload - Объект с фильтрами и Token.
     * @returns {object} Ответ API (файл или ссылка на него).
     */
    async export(payload) {
        if (!payload?.Token) {
            throw new Error('Token обязателен.');
        }

        const result = await this.post('Export', payload);
        this.saveArtifact('exportActivityEvents', result, 'export');
        return result;
    }

    /**
     * Get receive events of activity log
     */
    async listDarkWing(payload = {}, token = null) {
        const result = await this.post('ListDarkWing', payload, token);
        this.saveArtifact('listDarkWing', result, 'auto');
        return result;
    }

    /**
     * AUTO-GENERATED FROM SWAGGER
     */
    async walletReport(payload = {}, token = null) {
        const result = await this.post('WalletReport', payload, token);
        this.saveArtifact('walletReport', result, 'auto');
        return result;
    }
}

export default new ActivityEventController();
