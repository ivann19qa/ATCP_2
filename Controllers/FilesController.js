import BaseController from './BaseController.js';

export class FilesController extends BaseController {

    static CONTROLLER_NAME = 'Files';

    constructor() {
        super();
    }

    /**
     * Uploads a file (POST /Files/Upload)
     * @param {object} payload - Object with File and Token.
     * @returns {object} API response with Id and upload status.
     */
    async upload(payload) {
        if (!payload || !payload.File || !payload.Token) {
            throw new Error('Payload must contain File and Token.');
        }

        // Assuming a postForm method exists on BaseController for multipart/form-data
        const result = await this.postForm('Upload', payload);
        this.saveArtifact('uploadFile', result, 'file_upload');

        return result;
    }

    /**
     * Downloads a file by Id (POST /Files/Download)
     * @param {object} payload - Object with Id and Token.
     * @returns {string} File as a string or base64.
     */
    async download(payload) {
        if (!payload || !payload.Id || !payload.Token) {
            throw new Error('Payload must contain Id and Token.');
        }

        const result = await this.post('Download', payload);
        this.saveArtifact('downloadFile', result, `file_${payload.Id}`);

        return result;
    }

    /**
     * Deletes a file by Id (POST /Files/Delete)
     * @param {object} payload - Object with Id and Token.
     * @returns {object} API response with the operation status.
     */
    async delete(payload) {
        if (!payload || !payload.Id || !payload.Token) {
            throw new Error('Payload must contain Id and Token.');
        }

        const result = await this.post('Delete', payload);
        this.saveArtifact('deleteFile', result, `file_${payload.Id}_deleted`);

        return result;
    }

    /**
     * Retrieves file data by their Ids (POST /Files/List)
     * @param {object} payload - Object with RequestedIds[] and Token.
     * @returns {object} API response with the list of files.
     */
    async list(payload) {
        if (!payload?.Token) {
            // API Files/List требует валидный токен, иначе вернёт 401.
            throw new Error('Token is required to list uploaded files.');
        }

        const result = await this.post('List', payload);
        this.saveArtifact('listFiles', result, 'files_list');

        return result;
    }
}

export default new FilesController();
