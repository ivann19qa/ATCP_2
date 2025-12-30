// tests/common/settings.js
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Устанавливаем пути для ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Определяем путь к settings.json относительно корневой директории проекта
// (предполагая, что tests/common находится на два уровня ниже корня)
const settingsPath = path.resolve(__dirname, '../../settings.json');

let loadedSettings = {};

/**
 * Загружает настройки из settings.json.
 * При ошибке загрузки использует настройки по умолчанию.
 */
function loadSettings() {
    try {
        const data = fs.readFileSync(settingsPath, 'utf8');
        loadedSettings = JSON.parse(data);
        console.log('[SETTINGS] Настройки успешно загружены.');
    } catch (e) {
        // Логируем предупреждение и используем минимальные настройки по умолчанию
        console.warn('[SETTINGS] Не удалось загрузить settings.json, используются настройки по умолчанию: ', e.message);
        loadedSettings = { 
            options: { 
                cleanBeforeRun: false 
            } 
        };
    }
}

// Загружаем настройки немедленно при первом импорте модуля
loadSettings();

/**
 * Возвращает загруженные настройки.
 * @returns {object} Объект настроек.
 */
export function getSettings() {
    return loadedSettings;
}

// Также экспортируем объект настроек по умолчанию для удобства
export default loadedSettings;

// Если вам нужно, чтобы другие модули имели доступ только к опциям:
export const options = loadedSettings.options;