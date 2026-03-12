import fs from 'fs';
import path from 'path';
import FormData from 'form-data';
import { createHttpClient, ensureSuccess } from './httpClient.js';
import { getApiBaseUrlByController, getEnvWithAuthSettings, getSessionArtifactPath, loadStoredSession, saveSession } from './api.js'; 
import { resolveFromRepo, loadEnv, resolveUserKey } from './env.js';
import { writeText } from './files.js';
import UserController from '../../Controllers/AdminController.js'; 

const LEGACY_AUTH_TOKEN_FILE = resolveFromRepo('artifacts', 'auth', 'auth_token.txt');

function isRootUserType() {
    const raw = String(process.env.AUTO_USER_TYPE ?? '').trim().toLowerCase();
    return !raw || raw === 'root' || raw === 'common' || raw === 'default';
}

function getAuthTokenPath() {
    const env = loadEnv(undefined, { useCache: true });
    const userKey = resolveUserKey(env, {});
    if (!userKey || userKey === 'common') return LEGACY_AUTH_TOKEN_FILE;
    return resolveFromRepo('artifacts', 'auth', userKey, 'auth_token.txt');
}

function getSessionFilePath() {
    return getSessionArtifactPath({});
}

function extractTokenFromPayload(payload) {
    if (!payload) return null;

    if (typeof payload === 'string') {
        const trimmed = payload.trim();
        try {
            const parsed = JSON.parse(trimmed);
            return extractTokenFromPayload(parsed);
        } catch {
            const match = trimmed.match(/Token"?\s*[:=]\s*"?([A-Za-z0-9\-_.]+)/i);
            if (match) return match[1];
            return null;
        }
    }

    if (Array.isArray(payload)) {
        for (const item of payload) {
            const token = extractTokenFromPayload(item);
            if (token) return token;
        }
        return null;
    }

    if (typeof payload === 'object') {
        if (payload.Token) return payload.Token;
        if (payload.token) return payload.token;
        if (payload.SessionToken) return payload.SessionToken;
        if (payload.sessionToken) return payload.sessionToken;

        const nestedKeys = ['data', 'Data', 'result', 'Result', 'response', 'Response'];
        for (const key of nestedKeys) {
            if (key in payload) {
                const token = extractTokenFromPayload(payload[key]);
                if (token) return token;
                
            }
        }
    }

    return null;
}

async function requestAuthToken(client, env) {
    const formData = new FormData();
    formData.append('Email', env.LOGIN_EMAIL);
    formData.append('File', fs.createReadStream(env.KEY_PATH_RESOLVED));
    formData.append('PinCode', env.PINCODE);

    // ИСПРАВЛЕНИЕ: Явно добавили '/Auth/' для чистого клиента Axios
    const response = await client.post('/Auth/CreateAuthToken', formData, { 
        headers: { accept: 'text/plain', ...formData.getHeaders() },
        responseType: 'text',
    });

    ensureSuccess(response, 'Не удалось создать Auth Token');
    const token = extractTokenFromPayload(response.data);
    if (!token) throw new Error('Ответ CreateAuthToken не содержит токен авторизации');

    writeText(getAuthTokenPath(), token);
    return token;
}

async function performLogin(client, authToken) {
    const payload = { Token: authToken };
    
    // ИСПРАВЛЕНИЕ: Явно добавили '/Auth/' для чистого клиента Axios
    const response = await client.post('/Auth/Login', payload, { 
        headers: { 'Content-Type': 'application/json', accept: 'application/json' },
    });

    ensureSuccess(response, 'Не удалось выполнить Login');
    const sessionToken = extractTokenFromPayload(response.data);

    if (!sessionToken) {
        console.warn('Ответ Login не содержит явного токена. Проверьте формат ответа вручную.');
    }

    return { response, sessionToken };
}

export async function authenticate({ forceRefresh = false } = {}) {
    console.log('--- Auth: Запуск аутентификации ---');

    const env = getEnvWithAuthSettings();

    if (!forceRefresh) {
        const stored = loadStoredSession();
        if (stored?.sessionToken) {
            console.log('Auth Token:', stored.authToken);
            console.log('Session Token:', stored.sessionToken);
            if (stored.userName) console.log('User Name:', stored.userName);
            console.log('--- Auth: Завершено ---');
            return stored;
        }
    }

    const baseURL = getApiBaseUrlByController('Auth', env); 
    const client = createHttpClient({ baseURL });
    console.log(`[Auth] Base URL для аутентификации: ${baseURL}`); 

    const authToken = await requestAuthToken(client, env);
    console.log('Auth Token:', authToken);

    const { response, sessionToken } = await performLogin(client, authToken);
    const finalSessionToken = sessionToken || authToken;

    let userName = 'N/A';
    let selfResponse = null; 
    try {
        selfResponse = await UserController.getSelf({ Token: finalSessionToken }); 
        
        userName = selfResponse?.Data?.Name || selfResponse?.Name || 'N/A';
        
        if (selfResponse?.Status === 'Error') {
             throw new Error(`getSelf вернул ошибку: ${selfResponse.ErrorMessage || selfResponse.ErrorCode}`);
        }
    } catch (err) {
        console.warn(`Не удалось получить имя пользователя через /Admin/Self: ${err.message}`);
        throw err; 
    }

    const session = {
        authToken,
        sessionToken: finalSessionToken,
        loginResponse: response.data,
        status: response.status,
        createdAt: new Date().toISOString(),
        userName: userName, 
    };

    saveSession(session);
    console.log('Session Token:', session.sessionToken);
    console.log('User Name:', session.userName); 
    console.log('--- Auth: Завершено ---');

    return session;
}

export function getSessionToken({ forceRefresh = false } = {}) {
    if (forceRefresh) return null;
    const stored = loadStoredSession();
    return stored?.sessionToken ?? null;
}

export function getAuthTokenFromFile() {
    const primary = getAuthTokenPath();
    if (fs.existsSync(primary)) return fs.readFileSync(primary, 'utf8').trim();
    if (!isRootUserType() || !fs.existsSync(LEGACY_AUTH_TOKEN_FILE)) return null;
    return fs.readFileSync(LEGACY_AUTH_TOKEN_FILE, 'utf8').trim();
}

/**
 * @description Удаляет сохраненные файлы токенов (session.json и auth_token.txt),
 * чтобы гарантировать новый логин при следующем вызове authenticate.
 */
export function cleanupAuth() { 
    console.log('[Auth Cleanup] Вызов cleanupAuth() для очистки сохраненной сессии...');
    
    // Очистка session.json 
    try {
        if (fs.existsSync(getSessionFilePath())) {
            fs.unlinkSync(getSessionFilePath());
            console.log(`[Auth Cleanup] Файл сессии удален: ${getSessionFilePath()}`);
        } else {
             console.log(`[Auth Cleanup] Файл сессии не найден: ${getSessionFilePath()} (пропуск)`);
        }
    } catch (e) {
        console.warn(`[Auth Cleanup] Ошибка при удалении session.json: ${e.message}`);
    }
    
    // Очистка auth_token.txt
    try {
        if (fs.existsSync(getAuthTokenPath())) {
            fs.unlinkSync(getAuthTokenPath());
            console.log(`[Auth Cleanup] Файл auth_token.txt удален: ${getAuthTokenPath()}`);
        } else {
             console.log(`[Auth Cleanup] Файл auth_token.txt не найден: ${getAuthTokenPath()} (пропуск)`);
        }
    } catch (e) {
        console.warn(`[Auth Cleanup] Ошибка при удалении auth_token.txt: ${e.message}`);
    }
}
