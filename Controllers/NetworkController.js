import BaseController from './BaseController.js';

class NetworkController extends BaseController {
  static CONTROLLER_NAME = 'Network';

  constructor() {
    super();
  }

  /**
   * Retrieves network info for GUI flow (POST /Network/GetInfo).
   * @param {object} payload - Object with Token.
   * @returns {object} API response.
   */
  async getInfo(payload = {}) {
    if (!payload?.Token) throw new Error('Token is required.');
    const result = await this.post('GetInfo', payload);
    this.saveArtifact('getInfo', result, 'info');
    return result;
  }
}

export default new NetworkController();
