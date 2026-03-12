import path from 'path';
import fs from 'fs';
import { loadEnv, requireEnv, resolveFromRepo, resolveUserKey } from './env.js';

export const FOLDER_NAMES = 
{
    ARTIFACTS: 'artifacts', 
    AUTH: 'auth', 			
    COMMON: 'common',
};

// Объекты API_CONTROLLER и API_URLS удалены, так как они больше не используются.

const DEFAULT_PORT = '8646';
const LEGACY_AUTH_ARTIFACT = resolveFromRepo(FOLDER_NAMES.ARTIFACTS, FOLDER_NAMES.AUTH, 'session.json');

function isRootUserType(userType) {
    const raw = String(userType ?? process.env.AUTO_USER_TYPE ?? '').trim().toLowerCase();
    return !raw || raw === 'root' || raw === 'common' || raw === 'default';
}

function resolveAuthArtifactsDir({ userKey, userType } = {}) {
    const env = loadEnv(undefined, { useCache: true, userType });
    const resolvedKey = userKey || resolveUserKey(env, { userType });
    if (!resolvedKey || resolvedKey === 'common') {
        return resolveFromRepo(FOLDER_NAMES.ARTIFACTS, FOLDER_NAMES.AUTH);
    }
    return resolveFromRepo(FOLDER_NAMES.ARTIFACTS, FOLDER_NAMES.AUTH, resolvedKey);
}

export function normalizeServerUrl(rawUrl, port = DEFAULT_PORT) {
    if (!rawUrl) {
        throw new Error('Не указан адрес сервера в env.txt (AUTH_SERVER)');
    }
    const trimmed = rawUrl.replace(/\/$/, '');
    if (/:\d+$/.test(trimmed)) {
        return trimmed;
    }
    return `${trimmed}:${port}`;
}

/**
 * УНИФИЦИРОВАННАЯ ФУНКЦИЯ ДЛЯ ОПРЕДЕЛЕНИЯ BASE URL ПО ИМЕНИ КОНТРОЛЛЕРА
 * Теперь всегда возвращает только базовый URL сервера, так как имя контроллера
 * добавляется в BaseController.post.
 */
export function getApiBaseUrlByController(controllerName, env = loadEnv()) {
    const normalizedServerUrl = normalizeServerUrl(env.AUTH_SERVER);
    
    // ВСЕ контроллеры используют базовый URL
    return normalizedServerUrl; 
    
    // УДАЛЕН ИЗБЫТОЧНЫЙ SWITCH, который ранее был здесь
}

export function getSessionArtifactPath({ userKey, userType } = {}) {
    const dir = resolveAuthArtifactsDir({ userKey, userType });
    return path.join(dir, 'session.json');
}

export function loadStoredSession() {
    const primary = getSessionArtifactPath({});
    if (fs.existsSync(primary)) {
        try {
            const raw = fs.readFileSync(primary, 'utf8');
            return JSON.parse(raw);
        } catch (error) {
            console.warn('?? ??????? ????????? session.json, ????? ???????? ????????? ?????:', error.message);
            return null;
        }
    }
    if (!isRootUserType()) {
        return null;
    }
    if (!fs.existsSync(LEGACY_AUTH_ARTIFACT)) {
        return null;
    }
    try {
        const raw = fs.readFileSync(LEGACY_AUTH_ARTIFACT, 'utf8');
        return JSON.parse(raw);
    } catch (error) {
        console.warn('?? ??????? ????????? session.json, ????? ???????? ????????? ?????:', error.message);
        return null;
    }
}

export function saveSession(data) {
    const targetPath = getSessionArtifactPath({});
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(targetPath, JSON.stringify(data, null, 2), 'utf8');
}

export function clearSession() {
    const targetPath = getSessionArtifactPath({});
    if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
        console.log(`?????? ???????: ${targetPath}`);
    }
}

export function resolveKeyPath(keyPathFromEnv) {
    if (!keyPathFromEnv) {
        throw new Error('Переменная KEY_PATH не задана в env.txt');
    }

    const normalized = keyPathFromEnv.replace(/\\/g, '/');
    if (fs.existsSync(normalized)) {
        return normalized;
    }

    const fileName = path.basename(normalized);
    const candidate = resolveFromRepo(fileName);
    if (fs.existsSync(candidate)) {
        return candidate;
    }

    const repoFiles = fs.readdirSync(resolveFromRepo('.'));
    const keyFile = repoFiles.find((name) => name.toLowerCase().endsWith('.key'));
    if (keyFile) {
        return resolveFromRepo(keyFile);
    }

    throw new Error(`Файл ключа не найден. Проверьте значение KEY_PATH (${keyPathFromEnv}) или положите .key файл в корень репозитория.`);
}

export function getEnvWithAuthSettings() {
    const env = requireEnv(['AUTH_SERVER', 'LOGIN_EMAIL', 'PINCODE', 'KEY_PATH'], loadEnv());
    env.KEY_PATH_RESOLVED = resolveKeyPath(env.KEY_PATH);
    return env;
}
