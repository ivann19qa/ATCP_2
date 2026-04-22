import BaseController from './BaseController.js';

class AbstractPublicApiController extends BaseController {
    static API_MODE = 'public';
    static API_SERVER_ENV_KEY = 'PUBLIC_API_SERVER';
    static API_FALLBACK_SERVER_ENV_KEY = 'AUTH_SERVER';
    static API_DEFAULT_PORT = '8645';
    static API_FORCE_DEFAULT_PORT = true;
    static SWAGGER_SOURCE = 'public';
}

export default AbstractPublicApiController;
