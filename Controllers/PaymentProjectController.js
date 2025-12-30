import BaseController from './BaseController.js';

export class PaymentProjectController extends BaseController {

    static CONTROLLER_NAME = 'PaymentPageProject';

    constructor() {
        super();
    }

    // ------------------- Project Methods -------------------

    /**
     * Creates a new project (POST /PaymentPageProject/CreateProject).
     * @param {object} payload - Object containing project data and Token.
     * @returns {object} API response with information about the created project.
     */
    async createProject(payload) {
        if (!payload || !payload.Project || !payload.Token) {
            throw new Error('Payload must contain Project and Token.'); // Payload должен содержать Project и Token. -> Payload must contain Project and Token.
        }

        const result = await this.post('CreateProject', payload);
        this.saveArtifact('createProject', result, 'project_creation');

        return result;
    }

    /**
     * Updates an existing project (POST /PaymentPageProject/UpdateProject).
     * @param {object} payload - Object containing project data and Token.
     * @returns {object} API response with information about the updated project.
     */
    async updateProject(payload) {
        if (!payload || !payload.Project || !payload.Token) {
            throw new Error('Payload must contain Project and Token.'); // Payload должен содержать Project и Token. -> Payload must contain Project and Token.
        }

        const result = await this.post('UpdateProject', payload);
        // Assuming Project.Id exists for the artifact
        this.saveArtifact('updateProject', result, `project_${payload.Project.Id || 'unknown'}_update`);

        return result;
    }

    /**
     * Retrieves a project by ID (POST /PaymentPageProject/GetProject).
     * @param {object} payload - Object with Project Id and Token.
     * @returns {object} API response with project details and localization.
     */
    async getProject(payload) {
        if (!payload || !payload.Id || !payload.Token) {
            throw new Error('Payload must contain Id and Token.'); // Payload должен содержать Id и Token. -> Payload must contain Id and Token.
        }
        const result = await this.post('GetProject', payload);
        this.saveArtifact('getProject', result, `project_${payload.Id}`);
        return result;
    }

    /**
     * Retrieves a paginated list of projects (POST /PaymentPageProject/GetProjectList).
     * @param {object} payload - Object with filters, pagination, and Token.
     * @returns {object} API response with the list of projects.
     */
    async getProjectList(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Payload with Token is required.'); // Payload с Token обязателен. -> Payload with Token is required.
        }
        const result = await this.post('GetProjectList', payload);
        this.saveArtifact('getProjectList', result, 'project_list');
        return result;
    }

    /**
     * Retrieves a list of all projects for a combo-selector (POST /PaymentPageProject/GetProjectComboList).
     * THIS METHOD FIXES YOUR ERROR: "is not a function".
     * @param {object} payload - Object with Token.
     * @returns {object} API response with the list of projects.
     */
    async getProjectComboList(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Payload with Token is required.'); // Payload с Token обязателен. -> Payload with Token is required.
        }

        const result = await this.post('GetProjectComboList', payload);
        this.saveArtifact('getProjectComboList', result, 'project_combo_list');

        return result;
    }

    // ------------------- Invoice Methods -------------------

    /**
     * Retrieves a list of invoices (POST /PaymentPageProject/GetInvoiceList).
     * @param {object} payload - Object with filters, pagination, and Token.
     * @returns {object} API response with the list of invoices.
     */
    async getInvoiceList(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Payload with Token is required.'); // Payload с Token обязателен. -> Payload with Token is required.
        }

        const result = await this.post('GetInvoiceList', payload);
        this.saveArtifact('getInvoiceList', result, 'invoices_list');

        return result;
    }

    // ------------------- Reference Data Methods -------------------

    /**
     * Retrieves a list of available merchants (POST /PaymentPageProject/GetMerchantList).
     * @param {object} payload - Object with Token.
     * @returns {object} API response with the list of merchants.
     */
    async getMerchantList(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Payload with Token is required.'); // Payload с Token обязателен. -> Payload with Token is required.
        }

        const result = await this.post('GetMerchantList', payload);
        this.saveArtifact('getMerchantList', result, 'merchants_list');

        return result;
    }

    /**
     * Retrieves a list of available cryptocurrencies (POST /PaymentPageProject/GetCryptoCurrencyList).
     * @param {object} payload - Object with Token.
     * @returns {object} API response with the list of cryptocurrencies.
     */
    async getCryptoCurrencyList(payload) {
        if (!payload || !payload.Token) {
            throw new Error('Payload with Token is required.'); // Payload с Token обязателен. -> Payload with Token is required.
        }

        const result = await this.post('GetCryptoCurrencyList', payload);
        this.saveArtifact('getCryptoCurrencyList', result, 'crypto_list');

        return result;
    }
}

export default new PaymentProjectController();