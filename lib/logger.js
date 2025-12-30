import fs from 'fs';
import fsp from 'fs/promises'; 
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const ACTIVE_LOG_FILE_NAME = 'latest.log';
const DEFAULT_LOG_PATH = path.join('logs', 'common', ACTIVE_LOG_FILE_NAME);

let fileStream = null;
let currentFilePath = null;
let currentSuffix = 'default';
let currentConsoleLevel = LEVELS.info;
let currentFileLevel = LEVELS.debug; 
let maxFiles = 0;

/**
 * Formats a Date object into a timestamp string for archiving.
 * @param {Date} d
 * @returns {string}
 */
function formatDate(d) {
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
}

/**
 * Safely stringifies a value for logging.
 * @param {*} v
 * @returns {string}
 */
function safeStringify(v) {
    try {
        return typeof v === 'string' ? v : JSON.stringify(v);
    } catch (e) {
        return String(v);
    }
}

/**
 * Creates a single formatted log line.
 * @param {string} levelName
 * @param {any[]} args
 * @returns {string}
 */
function makeLine(levelName, args) {
    const ts = new Date().toISOString();
    const msg = Array.from(args).map(a => safeStringify(a)).join(' ');
    return `[${ts}] ${levelName.toUpperCase()} ${msg}\n`;
}

/**
 * Opens the file write stream for the given path.
 * @param {string} filePath
 */
function openFileStream(filePath) {
    if (fileStream && currentFilePath === filePath) return;

    if (fileStream) {
        try { fileStream.end(); } catch (e) {}
    }

    try {
        const dir = path.dirname(filePath);
        
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        
        fileStream = fs.createWriteStream(filePath, { flags: 'a' });
        currentFilePath = filePath;
        
        if (console._origLog) console._origLog(`[Logger: INFO] Log file opened successfully: ${filePath}`);

    } catch (e) {
        if (console._origError) {
            console._origError(`[LOGGER CRITICAL ERROR] Failed to open log file ${filePath} or create directory:`, e.message);
            console._origError(`[LOGGER FALLBACK] Switching to console-only output.`);
        }
        fileStream = null;
        currentFilePath = null;
    }
}

/**
 * Archives and cleans up old log files synchronously.
 * @param {string} patternPath - The full path to the active log file pattern (used to determine the directory).
 * @param {number} max - Maximum number of archive files to keep (excluding the active log).
 */
function rotateOldFilesSync(patternPath, max) {
    if (max <= 0) return;

    try {
        const dir = path.dirname(patternPath);
        const fileName = ACTIVE_LOG_FILE_NAME;
        const filePath = path.join(dir, fileName);

        if (!fs.existsSync(dir)) return;

        if (fs.existsSync(filePath)) {
            const stats = fs.statSync(filePath);
            const isRecent = (Date.now() - stats.mtimeMs) < (10 * 1000);

            if (stats.size > 0 && !isRecent) {
                const baseName = path.basename(fileName, path.extname(fileName));
                const archiveName = `${baseName}_archived_${formatDate(new Date())}${path.extname(fileName)}`;
                const archivePath = path.join(dir, archiveName);

                try {
                    fs.renameSync(filePath, archivePath);
                    if (console._origError) console._origError(`[LOGGER ROTATE] Archived: ${fileName} -> ${archiveName}`);
                } catch (e) {
                    if (console._origError) console._origError('[LOGGER ROTATE] Failed to rename active log file for archiving:', e.message);
                    return;
                }
            } else if (stats.size === 0 && !isRecent) {
                // Delete empty files older than the recent buffer
                fs.unlinkSync(filePath);
                if (console._origError) console._origError(`[LOGGER ROTATE] Deleted empty log file: ${fileName}`);
            } else if (isRecent) {
                // Skip rotation if the file is too new
                if (console._origError) console._origError(`[LOGGER ROTATE] Skipping rotation for ${fileName}: file is too recent.`);
            }
        }

        const all = fs.readdirSync(dir, { withFileTypes: false });
        const archivePattern = path.basename(fileName, path.extname(fileName)) + '_archived_';
        
        const matched = all.filter(f => f.startsWith(archivePattern))
                           .map(f => ({ f, p: path.join(dir, f) }));

        if (matched.length <= max) return;

        const stats = matched.map(m => ({ ...m, mtime: fs.statSync(m.p).mtimeMs }));
        stats.sort((a, b) => a.mtime - b.mtime);

        const remove = stats.slice(0, stats.length - max);
        for (const r of remove) {
            try {
                fs.rmSync(r.p, { force: true, recursive: true });
                if (console._origError) console._origError(`[LOGGER ROTATE] Deleted old archive: ${r.f}`);
            } catch (e) { /* Ignore rotation errors */ }
        }
    } catch (e) {
        if (console._origError) console._origError('[LOGGER ROTATE] An unexpected error occurred during rotation:', e.message);
    }
}

/**
 * Patches the global console object to intercept logs and redirect to file/original console.
 * @param {number} fileLevel - The minimum level to write to the file.
 */
function patchConsole(fileLevel) {
    if (console._origLog) return;

    console._origLog = console.log.bind(console);
    console._origInfo = console.info ? console.info.bind(console) : console._origLog;
    console._origWarn = console.warn.bind(console);
    console._origError = console.error.bind(console);
    console._origDebug = console.debug ? console.debug.bind(console) : console._origLog;

    const logToFile = (levelName, args) => {
        const lvl = LEVELS[levelName] || LEVELS.info;
        if (fileStream && lvl >= fileLevel) {
            try { fileStream.write(makeLine(levelName, args)); } catch (e) { /* Ignore write errors */ }
        }
    };

    const logToConsole = (levelName, args) => {
        const lvl = LEVELS[levelName] || LEVELS.info;
        if (lvl >= currentConsoleLevel) {
            // Determine the original function to call (e.g., _origError for 'error')
            const funcKey = `_orig${levelName.charAt(0).toUpperCase() + levelName.slice(1)}`;
            const actualFunc = console[funcKey] || console._origLog;

            if (actualFunc) actualFunc.apply(console, args);
        }
    };
    
    console.log = function(...args) {
        logToConsole('info', args);
        logToFile('info', args);
    };
    console.info = console.log;

    console.warn = function(...args) {
        logToConsole('warn', args);
        logToFile('warn', args);
    };

    console.error = function(...args) {
        logToConsole('error', args);
        logToFile('error', args);
    };

    console.debug = function(...args) {
        logToConsole('debug', args);
        logToFile('debug', args);
    };
}

/**
 * Checks if a given level should be logged to the console based on configuration.
 * @param {string} levelName
 * @returns {boolean}
 */
function shouldLog(levelName) {
    const lvl = LEVELS[levelName] || LEVELS.info;
    return lvl >= currentConsoleLevel;
}

/**
 * Creates logger methods that internally call the patched console methods.
 * @returns {{debug: (...a: any[]) => void, info: (...a: any[]) => void, warn: (...a: any[]) => void, error: (...a: any[]) => void}}
 */
function createLoggerMethods() {
    return {
        debug: (...a) => { if (shouldLog('debug')) console.debug(...a); },
        info: (...a) => { if (shouldLog('info')) console.log(...a); },
        warn: (...a) => { if (shouldLog('warn')) console.warn(...a); },
        error: (...a) => { if (shouldLog('error')) console.error(...a); }
    };
}

/**
 * Synchronously initializes the logger, determining user context, setting levels,
 * performing rotation, and opening the file stream.
 * @param {object} [settings={}] - Configuration settings object.
 * @returns {object} Logger methods (debug, info, warn, error).
 */
export function initSync(settings = {}) {

    let effectiveSuffix = 'common';
    
    const autoUserKey = process.env.AUTO_USER_KEY && String(process.env.AUTO_USER_KEY).trim();
    if (autoUserKey && autoUserKey !== 'common') {
        effectiveSuffix = autoUserKey;
    } else {
        const email = settings.LOGIN_EMAIL && String(settings.LOGIN_EMAIL).trim();
        if (email) {
            effectiveSuffix = email;
        }
    }

    if (effectiveSuffix === 'user' || !effectiveSuffix) {
        effectiveSuffix = 'common';
    }

    if (effectiveSuffix === currentSuffix && fileStream && currentFilePath) {
        return createLoggerMethods();
    }
    
    currentSuffix = effectiveSuffix;

    const config = settings.logging || {};
    const consoleCfg = config.console || { enabled: true, level: 'info' };
    const fileCfg = config.file || { enabled: true, path: DEFAULT_LOG_PATH, level: 'debug', maxFiles: 0 };

    currentConsoleLevel = LEVELS[consoleCfg.level] || LEVELS.info;
    currentFileLevel = LEVELS[fileCfg.level] || LEVELS.debug;
    maxFiles = fileCfg.maxFiles || 0;

    if (!console._origLog) {
        patchConsole(currentFileLevel);
    }

    if (fileCfg.enabled) {
        const normalizedSuffix = currentSuffix.toLowerCase().replace(/[^a-z0-9_.]/g, '_').trim();
        
        let userDirSegment;
        
        if (normalizedSuffix === 'common') {
            userDirSegment = path.join('logs', 'common');
        } else {
            userDirSegment = path.join('logs', 'users', normalizedSuffix);
        }
        
        const logFileName = ACTIVE_LOG_FILE_NAME;
        const fullLogPathPattern = path.join(userDirSegment, logFileName);
        const absoluteFilePath = path.resolve(process.cwd(), fullLogPathPattern);
        
        if (maxFiles > 0) {
            rotateOldFilesSync(absoluteFilePath, maxFiles);
        }

        openFileStream(absoluteFilePath);
    } else {
        if (fileStream) {
            try { fileStream.end(); } catch (e) {}
            fileStream = null;
            currentFilePath = null;
        }
    }

    return createLoggerMethods();
}

/**
 * Async initialization wrapper (delegates to synchronous setup).
 * @param {object} [settings=null]
 * @returns {Promise<object>}
 */
export async function init(settings = null) {
    return initSync(settings);
}

export default { init, initSync };