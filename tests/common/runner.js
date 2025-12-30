// tests/common/runner.js
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
// Импортируем настройки
import settings from './settings.js'; 
// Инициализируем глобальный логгер (чтобы все console.* писали в файл согласно settings.json)
import logger from '../../lib/logger.js';
// Инициализация логгера синхронно — чтобы сообщения, которые идут во время импорта,
// сразу писались и в файл
import { initSync as initLoggerSync } from '../../lib/logger.js';
try { initLoggerSync(settings); } catch(e){ /* ignore logger init failures */ }

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Флаг состояния: гарантирует, что очистка произойдет только один раз
let isCleanupPerformed = false;
import { syncCleanup } from '../../tools/cleanup.js';

// Выполняем синхронную очистку перед запуском тестов если в настройках включено или задан форс через env
if (!isCleanupPerformed) {
    const force = process.env.CLEAN_BEFORE_RUN === '1' || process.env.FORCE_CLEAN === '1';
    const cfgEnabled = !!(settings.cleanup && settings.cleanup.enabled);
    if (cfgEnabled || force) {
        console.log(`[RUNNER] Выполняется очистка перед запуском (force=${force})...`);
        try {
            syncCleanup({ force });
            console.log('[RUNNER] Очистка завершена');
        } catch (e) {
            console.error('[RUNNER] Ошибка при очистке:', e && e.stack ? e.stack : e);
        }
        isCleanupPerformed = true;
    }
}

// ************************************************

export const mochaHooks = {
    // ... (Mocha hooks)
    beforeAll() {
        console.log('>>> [RUNNER] Запуск тестовой сессии');
    },

    beforeEach() {
        console.log(`>>> [RUNNER] Начало теста: ${this.currentTest?.title}`);
    },

    afterEach() {
        console.log(`<<< [RUNNER] Завершён тест: ${this.currentTest?.title}`);
    },

    afterAll() {
        console.log('<<< [RUNNER] Все тесты завершены');
    }
};