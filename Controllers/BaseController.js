import fs from 'fs';
import path from 'path';
import { allure } from 'allure-mocha/runtime.js';
import { performance } from 'perf_hooks';
import FormData from 'form-data';
import { createHttpClient, ensureSuccess } from '../tests/common/httpClient.js';
import { loadStoredSession, FOLDER_NAMES, getApiBaseUrlByController } from '../tests/common/api.js';
import { loadEnv, resolveFromRepo } from '../tests/common/env.js';
import { formatForLog } from '../tests/common/date.js';
import { getSettings } from '../tests/common/settings.js';
import { sanitizeForReporting } from '../tests/common/reportSanitizer.js';
import crypto from 'crypto';
import { initSync } from '../lib/logger.js';

const IS_CATALOG_RUN = process.env.CATALOG_RUN === '1';

const sanitizeUserKey = value =>
    String(value || '').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '_') || 'common';
const userKeyForArtifacts = sanitizeUserKey(process.env.AUTO_USER_KEY || 'common');
// Allure ???????? ? ????? ???????, ????? ????? ??? ??????.
const ALLURE_RESULTS_DIR = resolveFromRepo('allure-results');
const ARTIFACTS_ROOT_DIR = userKeyForArtifacts === 'common'
    ? resolveFromRepo(FOLDER_NAMES.ARTIFACTS, 'common')
    : resolveFromRepo(FOLDER_NAMES.ARTIFACTS, 'users', userKeyForArtifacts);

const settings = getSettings();
try { initSync(settings); } catch (e) {
    console.error('[BaseController] Logger initialization error:', e.message);
}

function ensureAllureDir() {
    if (!fs.existsSync(ALLURE_RESULTS_DIR)) fs.mkdirSync(ALLURE_RESULTS_DIR, { recursive: true });
}

function _uuid() {
    return crypto.randomUUID ? crypto.randomUUID() : ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g, c =>
        (c ^ crypto.randomBytes(1)[0] & 15 >> c / 4).toString(16)
    );
}

function writeAttachmentSync(name, content, type = 'text/plain') {
    ensureAllureDir();
    const ext = type.includes('json') ? '.json' : (type.includes('html') ? '.html' : '.txt');
    const filename = `${_uuid()}-attachment${ext}`;
    const full = path.join(ALLURE_RESULTS_DIR, filename);
    try {
        const normalized = (content && typeof content === 'object') ? sanitizeForReporting(content) : content;
        if (normalized && typeof normalized === 'object') fs.writeFileSync(full, JSON.stringify(normalized, null, 2), 'utf8');
        else fs.writeFileSync(full, String(normalized ?? ''), 'utf8');
    } catch {}
    return { name, type, source: filename };
}

function writeTestResultSync({ name, fullName, status, labels = [], attachments = [], parameters = [], description = '', steps = [] }, { error, startedAt, durationMs } = {}) {
    ensureAllureDir();
    const id = _uuid();
    const start = Number(startedAt) || Date.now();
    const stop = (typeof durationMs === 'number' && isFinite(durationMs)) ? start + Math.max(1, Math.floor(durationMs)) : start + 1;
    const result = {
        uuid: id, name, fullName: fullName || name,
        status: status || (error ? 'failed' : 'passed'),
        stage: 'finished',
        statusDetails: error ? { message: error.message, trace: error.stack } : undefined,
        labels, parameters, description, steps, attachments, start, stop,
    };
    const filePath = path.join(ALLURE_RESULTS_DIR, `${id}-result.json`);
    try { fs.writeFileSync(filePath, JSON.stringify(result, null, 2), 'utf8'); } catch {}
    return { id, filePath };
}

const endpointStats = {};
globalThis.__ALLURE_REGISTRY__ = globalThis.__ALLURE_REGISTRY__ || { topSuiteCreated: false, controllers: new Map() };

function updateStats(route, durationMs, isError = false) {
    if (!endpointStats[route]) endpointStats[route] = { calls: 0, errors: 0, totalDuration: 0 };
    endpointStats[route].calls++;
    endpointStats[route].totalDuration += durationMs;
    if (isError) endpointStats[route].errors++;
}

function saveStatsToFile() {
    const summaryFile = path.resolve(ARTIFACTS_ROOT_DIR, 'endpoints-summary.json');
    const grouped = {};
    for (const [route, s] of Object.entries(endpointStats)) {
        const [controller, endpoint] = route.split('/');
        const controllerKey = controller.charAt(0).toUpperCase() + controller.slice(1);
        if (!grouped[controllerKey]) grouped[controllerKey] = [];
        grouped[controllerKey].push({ endpoint, calls: s.calls, errors: s.errors || 0, avgDuration: +(s.totalDuration / s.calls).toFixed(2) });
    }
    for (const c of Object.keys(grouped)) grouped[c].sort((a, b) => a.endpoint.localeCompare(b.endpoint));
    fs.mkdirSync(path.dirname(summaryFile), { recursive: true });
    fs.writeFileSync(summaryFile, JSON.stringify(grouped, null, 2), 'utf8');
    console.log(`[BaseController] Endpoints summary saved: ${summaryFile}`);
    return summaryFile;
}

function isArrayBufferLike(value) {
    return (
        value instanceof ArrayBuffer ||
        ArrayBuffer.isView(value)
    );
}

function bufferFromUnknown(content, encoding = 'base64') {
    if (content === undefined || content === null) {
        return Buffer.alloc(0);
    }
    if (Buffer.isBuffer(content)) return content;
    if (content instanceof ArrayBuffer) return Buffer.from(new Uint8Array(content));
    if (isArrayBufferLike(content)) {
        const view = content;
        return Buffer.from(view.buffer, view.byteOffset, view.byteLength);
    }
    if (typeof content === 'string') {
        const normalizedEncoding = (encoding || 'utf8').toLowerCase();
        if (normalizedEncoding === 'base64') return Buffer.from(content, 'base64');
        return Buffer.from(content, normalizedEncoding);
    }
    return Buffer.from(String(content));
}

function normalizeFormFileDescriptor(descriptor) {
    const defaultName = `upload_${Date.now()}.bin`;
    const defaultType = 'application/octet-stream';
    if (descriptor === undefined || descriptor === null) {
        throw new Error('File descriptor must contain data.');
    }

    if (
        Buffer.isBuffer(descriptor) ||
        descriptor instanceof ArrayBuffer ||
        isArrayBufferLike(descriptor) ||
        typeof descriptor === 'string'
    ) {
        const buffer = bufferFromUnknown(descriptor, 'base64');
        return {
            buffer,
            filename: defaultName,
            contentType: defaultType,
            summary: { filename: defaultName, sizeBytes: buffer.length, encoding: 'base64' },
        };
    }

    if (typeof descriptor === 'object') {
        const pathValue =
            typeof descriptor.path === 'string'
                ? descriptor.path
                : typeof descriptor.filePath === 'string'
                ? descriptor.filePath
                : null;
        if (pathValue) {
            const resolvedPath = path.isAbsolute(pathValue)
                ? pathValue
                : path.resolve(process.cwd(), pathValue);
            if (!fs.existsSync(resolvedPath)) {
                throw new Error(`File not found: ${resolvedPath}`);
            }
            const buffer = fs.readFileSync(resolvedPath);
            const filename = descriptor.filename || path.basename(resolvedPath) || defaultName;
            const contentType = descriptor.contentType || defaultType;
            return {
                buffer,
                filename,
                contentType,
                summary: { filename, sizeBytes: buffer.length, encoding: 'binary' },
            };
        }
        const {
            content,
            filename = defaultName,
            contentType = defaultType,
            encoding = 'base64',
        } = descriptor || {};
        const buffer = bufferFromUnknown(content ?? descriptor, encoding);
        return {
            buffer,
            filename,
            contentType,
            summary: { filename, sizeBytes: buffer.length, encoding: encoding || 'utf8' },
        };
    }

    const buffer = bufferFromUnknown(descriptor, 'utf8');
    return {
        buffer,
        filename: defaultName,
        contentType: defaultType,
        summary: { filename: defaultName, sizeBytes: buffer.length, encoding: 'utf8' },
    };
}

// Поля, которые должны уходить как бинарные файлы в multipart/form-data.
const FORM_FILE_FIELDS = new Set(['File', 'RootKey']);

function buildFormDataPayload(payload = {}) {
    const formData = new FormData();
    const sanitized = {};
    for (const [key, value] of Object.entries(payload || {})) {
        if (value === undefined || value === null) continue;
        if (FORM_FILE_FIELDS.has(key)) {
            const { buffer, filename, contentType, summary } = normalizeFormFileDescriptor(value);
            formData.append(key, buffer, { filename, contentType });
            sanitized[key] = summary;
            continue;
        }
        const formattedValue =
            typeof value === 'object' && !(value instanceof Date)
                ? JSON.stringify(value)
                : String(value);
        formData.append(key, formattedValue);
        sanitized[key] = value;
    }
    return { formData, sanitizedPayload: sanitizeForReporting(sanitized) };
}

process.on('exit', () => {
    let summaryFilePath = null;
    try { summaryFilePath = saveStatsToFile(); } catch (e) { console.error('[BaseController] Error saving statistics:', e.message); }
    try { BaseController.printAllEndpoints(); } catch {}
    try {
        const reg = globalThis.__ALLURE_REGISTRY__ || { controllers: new Map() };
        const snapshot = {};
        for (const [k, v] of reg.controllers.entries()) snapshot[v.display || k] = Array.from(v.endpoints || []).sort();
        const outFile = path.resolve(ARTIFACTS_ROOT_DIR, 'endpoints-registry.json');
        fs.mkdirSync(path.dirname(outFile), { recursive: true });
        fs.writeFileSync(outFile, JSON.stringify(snapshot, null, 2), 'utf8');
        console.log(`[BaseController] Endpoints registry saved at exit: ${outFile}`);
    } catch (e) { console.error('[BaseController] Failed saving endpoints registry at exit:', e.message); }
});

const initializedControllers = new Set();

class BaseController {
    static CONTROLLER_NAME = '';

    constructor() {
        if (!new.target.CONTROLLER_NAME) throw new Error(`Subclass ${new.target.name} must declare static property CONTROLLER_NAME.`);
        const env = loadEnv();
        if (!env.PINCODE) throw new Error('PINCODE is not set in env.txt');
        if (!env.AUTH_SERVER) throw new Error('AUTH_SERVER is not set in env.txt');
        this.controllerName = new.target.CONTROLLER_NAME;
        // *** ИЗМЕНЕНИЕ 1: УДАЛЕНА строка this._initialSession = loadStoredSession();
        this.env = env;
        this.pinCode = env.PINCODE;
        // *** ИЗМЕНЕНИЕ 2: Прямой вызов loadStoredSession() для userName
        let userNameRaw = loadStoredSession()?.userName || 'unknown_user';
        this.userName = ['N_A', 'N/A'].includes(userNameRaw) ? 'unknown_user' : userNameRaw;
        this.baseURL = getApiBaseUrlByController(this.controllerName, this.env);
        this.artifactsPath = path.join(ARTIFACTS_ROOT_DIR, this.controllerName.toLowerCase());
        this.httpClient = createHttpClient({ baseURL: this.baseURL });
        this.createArtifactsDirectory();
        if (!initializedControllers.has(this.controllerName)) {
            console.debug(`[BaseController] Controller: ${this.controllerName}`);
            initializedControllers.add(this.controllerName);
        }
    }

    updateUserName(newUserNameRaw) {
        this.userName = (!newUserNameRaw || ['N_A', 'N/A'].includes(newUserNameRaw)) ? 'unknown_user' : newUserNameRaw;
    }

    createArtifactsDirectory() {
        if (!fs.existsSync(this.artifactsPath)) fs.mkdirSync(this.artifactsPath, { recursive: true });
    }

    getArtifactFilePath(filename) {
        return path.join(this.artifactsPath, filename);
    }

    saveArtifact(prefix, data, identifier = '') {
        if (!data) return;
        const timestamp = formatForLog(new Date()).replace(/:/g, '-');
        const idPart = identifier ? `_${identifier}` : '';
        const fileName = `${prefix}_${timestamp}${idPart}.json`;
        const filePath = this.getArtifactFilePath(fileName);
        try { fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8'); } catch {}
    }

    _prepareAuthParams(data = {}, token = null, authOptions = {}) {
        // *** ИЗМЕНЕНИЕ 3: Принудительная перезагрузка сессии (обход кэша) ***
        const storedSession = loadStoredSession(true); 
        const effectiveToken = token || storedSession?.sessionToken || storedSession?.authToken || null;
        const finalData = { ...data };
        const skipPinCode = Boolean(authOptions?.skipPinCode);
        if (effectiveToken && !('Token' in finalData)) finalData.Token = effectiveToken;
        if (this.pinCode && !skipPinCode && !('PinCode' in finalData)) finalData.PinCode = this.pinCode;
        return finalData;
    }

    _buildEndpoint(endpoint) {
        let e = endpoint.trim();
        const upper = this.controllerName.charAt(0).toUpperCase() + this.controllerName.slice(1);
        if (!e.startsWith('/')) e = `/${upper}/${e}`;
        return e;
    }

    _registerEndpoint(endpoint, httpMethod = null) {
        const registry = globalThis.__ALLURE_REGISTRY__;
        const cleanEndpoint = (endpoint || '').replace(/^\//, '').trim();
        if (!IS_CATALOG_RUN) {
            if (!registry.topSuiteCreated) {
                try { allure.parentSuite('Endpoints'); } catch {}
                registry.topSuiteCreated = true;
            }
        }
        const controllerKey = this.controllerName;
        if (!registry.controllers.has(controllerKey)) {
            registry.controllers.set(controllerKey, { display: this.controllerName, endpoints: new Set() });
        }
        const entry = registry.controllers.get(controllerKey);
        const endpointsSet = entry.endpoints;
        if (!endpointsSet.has(cleanEndpoint)) {
            endpointsSet.add(cleanEndpoint);
            if (!IS_CATALOG_RUN) {
                try { allure.label('feature', this.controllerName); } catch {}
                try { allure.label('endpoint', cleanEndpoint); } catch {}
                if (httpMethod) try { allure.label('method', httpMethod); } catch {}
            }
        }
        return { fullRoute: `${this.controllerName}/${cleanEndpoint}`, stepName: `${this.controllerName}.${cleanEndpoint}` };
    }

  async _executeRequest(method, endpoint, dataOrParams, token, isPost) {
    let requestMeta = null;
    let skipPinCode = false;
    const hasPayloadObject = dataOrParams && typeof dataOrParams === 'object';
    if (hasPayloadObject && Object.prototype.hasOwnProperty.call(dataOrParams, '__meta')) {
      const metaSource = dataOrParams.__meta;
      if (metaSource && typeof metaSource === 'object') {
        requestMeta = { ...metaSource };
      }
      delete dataOrParams.__meta;
    }
    if (hasPayloadObject && Object.prototype.hasOwnProperty.call(dataOrParams, '__skipPinCode')) {
      skipPinCode = Boolean(dataOrParams.__skipPinCode);
      delete dataOrParams.__skipPinCode;
    }
    const start = performance.now();
    const { fullRoute } = this._registerEndpoint(endpoint, method);
    const finalDataOrParams = this._prepareAuthParams(dataOrParams, token, { skipPinCode });
    const finalEndpoint = this._buildEndpoint(endpoint);
    const headers = { 'Accept': 'application/json' };
    if (isPost) headers['Content-Type'] = 'application/json';
    const axiosOptions = { headers };
    if (requestMeta?.responseType) {
      axiosOptions.responseType = requestMeta.responseType;
    }
    if (requestMeta?.timeoutMs && isFinite(requestMeta.timeoutMs)) {
      // ограничиваем длительные запросы, чтобы runner мог корректно скипать шаги по таймауту
      axiosOptions.timeout = Number(requestMeta.timeoutMs);
    }

    try {
      const response = isPost
        ? await this.httpClient.post(finalEndpoint, finalDataOrParams, axiosOptions)
        : await this.httpClient.get(finalEndpoint, { ...axiosOptions, params: finalDataOrParams });

            const duration = performance.now() - start;
            const isLogicalError = String(response?.data?.Status).toLowerCase() === 'error';
            const errorMessage = isLogicalError ? response.data.ErrorMessage || JSON.stringify(response.data, null, 2) : null;
            updateStats(fullRoute, duration, isLogicalError);

            console.debug(`[${this.controllerName}]: ${method} ${finalEndpoint} - Request:`, finalDataOrParams);
            console.debug(`[${this.controllerName}]: ${method} ${finalEndpoint} - Response Status: ${response.status}`);
        console.debug(`[${this.controllerName}]: ${method} ${finalEndpoint} - Response Data:`, response.data);

        const responsePayload = response?.data?.response ?? response?.data;
        const sanitizedResponsePayload = sanitizeForReporting(responsePayload);
        if (sanitizedResponsePayload && typeof sanitizedResponsePayload === 'object') delete sanitizedResponsePayload.request;

        if (!IS_CATALOG_RUN) {
            const reqAtt = writeAttachmentSync('Request', finalDataOrParams, 'application/json');
            const respAtt = writeAttachmentSync('Response', sanitizedResponsePayload ?? responsePayload, 'application/json');
            const allureStatus = isLogicalError ? 'failed' : 'passed';
            writeTestResultSync({
                name: `${this.controllerName}/${endpoint}`,
                    fullName: `${this.controllerName}/${endpoint}`,
                    status: allureStatus,
                    labels: [
                        { name: 'controller', value: this.controllerName },
                        ...(isLogicalError ? [{ name: 'type', value: 'logical_error' }] : [])
                    ],
                    attachments: [reqAtt, respAtt],
                    description: isLogicalError ? `Logical error inside 200 response: ${errorMessage}` : ''
                }, {
                    startedAt: start,
                    durationMs: duration,
                    error: isLogicalError ? new Error(`Logical Error (Status=Error): ${errorMessage}`) : undefined
                });
            }

        if (isLogicalError) {
            this.saveArtifact(`error_logical_${method.toLowerCase()}`, sanitizeForReporting(response.data), finalEndpoint.replace(/\//g, '_'));
            throw new Error(`API Logical Error at ${finalEndpoint}: ${errorMessage}`);
        }

        this.saveArtifact(`request_${method.toLowerCase()}`, finalDataOrParams, finalEndpoint.replace(/\//g, '_'));
        this.saveArtifact(`response_${method.toLowerCase()}`, sanitizedResponsePayload ?? responsePayload, finalEndpoint.replace(/\//g, '_'));

            ensureSuccess(response);
            return {
                request: { method, url: this.baseURL + finalEndpoint, body: finalDataOrParams },
                response: response.data
            };

        } catch (error) {
            const duration = performance.now() - start;
            updateStats(fullRoute, duration, true);
            if (error?.response) {
                const { status, statusText, data } = error.response;
                console.error(`[${this.controllerName}]: ${method} ${finalEndpoint} - HTTP Error ${status}:`, data);
            if (!IS_CATALOG_RUN) {
                const respAtt = writeAttachmentSync('Error response', sanitizeForReporting(data || error.response), 'application/json');
                writeTestResultSync({
                    name: `${this.controllerName}/${endpoint}`,
                        fullName: `${this.controllerName}/${endpoint}`,
                        status: 'failed',
                        labels: [{ name: 'controller', value: this.controllerName }],
                        attachments: [respAtt]
                    }, { error, startedAt: start, durationMs: duration });
                }
            this.saveArtifact(`error_${status}_${method.toLowerCase()}`, sanitizeForReporting(data), finalEndpoint.replace(/\//g, '_'));
                throw new Error(`Error ${method} ${finalEndpoint}: ${status} ${statusText}`);
            }
            throw error;
        }
  }

  async postForm(endpoint, payload = {}, token = null) {
    let requestMeta = null;
    let skipPinCode = false;
    const hasPayloadObject = payload && typeof payload === 'object' && !Array.isArray(payload);
    if (hasPayloadObject && Object.prototype.hasOwnProperty.call(payload, '__meta')) {
      const metaSource = payload.__meta;
      if (metaSource && typeof metaSource === 'object') {
        requestMeta = { ...metaSource };
      }
      delete payload.__meta;
    }
    if (hasPayloadObject && Object.prototype.hasOwnProperty.call(payload, '__skipPinCode')) {
      skipPinCode = Boolean(payload.__skipPinCode);
      delete payload.__skipPinCode;
    }

    const start = performance.now();
    const { fullRoute } = this._registerEndpoint(endpoint, 'POST');
    const preparedPayload = this._prepareAuthParams(payload, token, { skipPinCode });
    const { formData, sanitizedPayload } = buildFormDataPayload(preparedPayload);
    const finalEndpoint = this._buildEndpoint(endpoint);
    const headers = { ...formData.getHeaders(), Accept: 'application/json' };
    const axiosOptions = { headers };
    if (requestMeta?.responseType) {
      axiosOptions.responseType = requestMeta.responseType;
    }
    if (requestMeta?.timeoutMs && isFinite(requestMeta.timeoutMs)) {
      axiosOptions.timeout = Number(requestMeta.timeoutMs);
    }

    try {
      const response = await this.httpClient.post(finalEndpoint, formData, axiosOptions);
      const duration = performance.now() - start;
      const isLogicalError = String(response?.data?.Status).toLowerCase() === 'error';
      const errorMessage = isLogicalError
        ? response.data.ErrorMessage || JSON.stringify(response.data, null, 2)
        : null;
      updateStats(fullRoute, duration, isLogicalError);

      const responsePayload = response?.data?.response ?? response?.data;
      const sanitizedResponsePayload = sanitizeForReporting(responsePayload);
      if (sanitizedResponsePayload && typeof sanitizedResponsePayload === 'object') {
        delete sanitizedResponsePayload.request;
      }

      if (!IS_CATALOG_RUN) {
        const reqAtt = writeAttachmentSync('Request', sanitizedPayload, 'application/json');
        const respAtt = writeAttachmentSync(
          'Response',
          sanitizedResponsePayload ?? responsePayload,
          'application/json'
        );
        const allureStatus = isLogicalError ? 'failed' : 'passed';
        writeTestResultSync(
          {
            name: `${this.controllerName}/${endpoint}`,
            fullName: `${this.controllerName}/${endpoint}`,
            status: allureStatus,
            labels: [
              { name: 'controller', value: this.controllerName },
              ...(isLogicalError ? [{ name: 'type', value: 'logical_error' }] : []),
            ],
            attachments: [reqAtt, respAtt],
            description: isLogicalError ? `Logical error inside 200 response: ${errorMessage}` : '',
          },
          {
            startedAt: start,
            durationMs: duration,
            error: isLogicalError ? new Error(`Logical Error (Status=Error): ${errorMessage}`) : undefined,
          }
        );
      }

      if (isLogicalError) {
        this.saveArtifact(
          `error_logical_post_form`,
          sanitizeForReporting(response.data),
          finalEndpoint.replace(/\//g, '_')
        );
        throw new Error(`API Logical Error at ${finalEndpoint}: ${errorMessage}`);
      }

      this.saveArtifact(
        'request_post_form',
        sanitizedPayload,
        finalEndpoint.replace(/\//g, '_')
      );
      this.saveArtifact(
        'response_post_form',
        sanitizedResponsePayload ?? responsePayload,
        finalEndpoint.replace(/\//g, '_')
      );

      ensureSuccess(response);
      return {
        request: { method: 'POST_FORM', url: this.baseURL + finalEndpoint, body: sanitizedPayload },
        response: response.data,
      };
    } catch (error) {
      const duration = performance.now() - start;
      updateStats(fullRoute, duration, true);
      if (error?.response) {
        const { status, statusText, data } = error.response;
        console.error(`[${this.controllerName}]: POST ${finalEndpoint} - HTTP Error ${status}:`, data);
        if (!IS_CATALOG_RUN) {
          const respAtt = writeAttachmentSync(
            'Error response',
            sanitizeForReporting(data || error.response),
            'application/json'
          );
          writeTestResultSync(
            {
              name: `${this.controllerName}/${endpoint}`,
              fullName: `${this.controllerName}/${endpoint}`,
              status: 'failed',
              labels: [{ name: 'controller', value: this.controllerName }],
              attachments: [respAtt],
            },
            { error, startedAt: start, durationMs: duration }
          );
        }
        this.saveArtifact(
          `error_${status}_post_form`,
          sanitizeForReporting(data),
          finalEndpoint.replace(/\//g, '_')
        );
        throw new Error(`Error POST ${finalEndpoint}: ${status} ${statusText}`);
      }
      throw error;
    }
  }

  async post(endpoint, payload = {}, token = null) {
    return this._executeRequest('POST', endpoint, payload, token, true);
  }

    async get(endpoint, params = {}, token = null) {
        return this._executeRequest('GET', endpoint, params, token, false);
    }

    static printAllEndpoints() {
        const statsKeys = Object.keys(endpointStats);
        if (statsKeys.length === 0) return;
        console.log('\n=== All Controllers and Called Endpoints ===');
        const controllerEndpointsMap = new Map();
        for (const [route, s] of Object.entries(endpointStats)) {
            const [controller, endpoint] = route.split('/');
            const controllerKey = controller.charAt(0).toUpperCase() + controller.slice(1);
            if (!controllerEndpointsMap.has(controllerKey)) controllerEndpointsMap.set(controllerKey, []);
            controllerEndpointsMap.get(controllerKey).push({ endpoint, calls: s.calls, errors: s.errors || 0, avgDuration: +(s.totalDuration / s.calls).toFixed(2) });
        }
        const sortedControllers = Array.from(controllerEndpointsMap.entries()).sort();
        for (const [name, endpoints] of sortedControllers) {
            console.log(`Controller: ${name}`);
            endpoints.sort((a, b) => a.endpoint.localeCompare(b.endpoint));
            endpoints.forEach(e => {
                const status = e.errors > 0 ? `(Errors: ${e.errors})` : '';
                console.log(` - ${e.endpoint} (Calls: ${e.calls}, Avg: ${e.avgDuration}ms) ${status}`);
            });
        }
        console.log('============================================\n');
    }
}

export default BaseController;
