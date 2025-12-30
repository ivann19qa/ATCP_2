import BaseController from './BaseController.js';

export class BlockchainController extends BaseController {

    static CONTROLLER_NAME = 'Blockchain';

    constructor() {
        super();
    }

    /**
     * Retrieves the list of available blockchains (POST /Blockchain/GetBlockchains).
     * @param {object} payload - Object containing the Token.
     * @returns {object} API response with the list of blockchains.
     */
    async getBlockchains(payload) {
        // УДАЛЕНО: Жесткая проверка токена. 
        // Теперь мы полагаемся на логику BaseController (this.post)
        // для автоматического добавления токена.
        
        const result = await this.post('GetBlockchains', payload);
        this.saveArtifact('getBlockchains', result, 'blockchains');
        return result;
    }
}

export default new BlockchainController();