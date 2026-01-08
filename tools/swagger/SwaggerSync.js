import fs from 'fs/promises';
import path from 'path';
import { promisify } from 'util';
import { loadSwagger } from './Loader.js';
import { scanControllers } from './ControllerScanner.js';
import { diffSwaggerWithControllers } from './SwaggerDiff.js';

const FIX_MODE = process.argv.includes('--fix');
const STRICT_MODE = process.argv.includes('--strict') || FIX_MODE;
const BACKUP_MODE = process.argv.includes('--backup');
const BACKUP_DIR = path.join(process.cwd(), 'artifacts/backups');

const sleep = promisify(setTimeout);

// Правила исправления известных опечаток в Swagger
const ACTION_NAME_MAPPING = {
    'BulkNewAdresses': 'BulkNewAddresses',
    'BulkNewAdressesPrepare': 'BulkNewAddressesPrepare',
    'BulklWithdrawal': 'BulkWithdrawal'
};

export async function run() {
    console.log('\n>>> Swagger Sync - Controller Check');
    console.log('========================================');
    // Удалено упоминание (PURGE) в режиме
    console.log(`Mode: ${FIX_MODE ? 'FIX' : 'CHECK'}${STRICT_MODE ? ' (STRICT)' : ''}${BACKUP_MODE ? ' (BACKUP)' : ''}`);

    const swagger = await loadSwagger();
    const swaggerPaths = swagger?.raw?.paths || swagger?.swagger?.paths;
    
    if (!swaggerPaths) {
        console.error('[ERROR] Invalid Swagger data - no paths found');
    }

    console.log(`[Swagger] Loaded: ${Object.keys(swaggerPaths).length} paths`);

    let controllers = await scanControllers();

    console.log('\n--- Scanning Controllers ---');
    const controllerList = Object.entries(controllers).map(([n, c]) => 
        `  ${n}: ${c.apiCount} API, ${c.helperCount} helpers`
    ).join('\n');
    console.log(controllerList || '  No controllers found');
    console.log(`\nTotal controllers loaded: ${Object.keys(controllers).length}`);

    const { report } = diffSwaggerWithControllers({
        swagger: swaggerPaths,
        controllers
    });

    console.log('\n===========================================');
    console.log('CONTROLLER CHANGES');
    console.log('===========================================');

    // === ОТСУТСТВУЮЩИЕ КОНТРОЛЛЕРЫ ===
    const missingControllers = new Set(
        report.new.filter(i => i.action === '**CONTROLLER_MISSING**').map(i => i.controller)
    );

    if (missingControllers.size > 0) {
        console.log(`\n🆕 MISSING CONTROLLERS: ${missingControllers.size}`);
        console.log(`    controllers: ${Array.from(missingControllers).join(', ')}`);
        
        if (FIX_MODE && !STRICT_MODE) {
            console.log('\n[WARNING] Creating new controllers from Swagger (business logic will be missing!)');
            for (const ctrlName of missingControllers) {
                await createControllerFromSwagger(ctrlName, swaggerPaths);
                console.log(`[CREATE] ${ctrlName}Controller.js`);
                await sleep(200);
            }
            controllers = await scanControllers();
        } else if (STRICT_MODE) {
            console.log('\n[SKIP] In STRICT mode, missing controllers must be restored manually.');
            console.log('    Run without --strict to auto-generate, or use git:');
            console.log('    git checkout HEAD -- Controllers/<Name>Controller.js');
        }
    }

    // === НОВЫЕ МЕТОДЫ ===
    const newMethods = report.new.filter(i => !i.isNewController);
    if (newMethods.length > 0) {
        console.log(`\nNEW METHODS: ${newMethods.length}\n`);
        
        const grouped = {};
        for (const item of newMethods) {
            grouped[item.controller] ??= [];
            grouped[item.controller].push(item);
        }

        for (const [controller, items] of Object.entries(grouped)) {
            console.log(`${controller}Controller:`);
            items.forEach(item => {
                const paramCount = item.swaggerInfo?.parameters?.length || 0;
                console.log(`    + ${item.action}${paramCount > 0 ? ` (${paramCount} params)` : ''}`);
            });
        }

        if (FIX_MODE) {
            await addMissingMethods(grouped, controllers, swaggerPaths);
        }
    }

    // === УДАЛЕННЫЕ МЕТОДЫ (ТОЛЬКО ЛОГИРОВАНИЕ) ===
    if (report.removed.length > 0) {
        console.log(`\nREMOVED METHODS: ${report.removed.length}\n`);
        const grouped = {};
        for (const item of report.removed) {
            grouped[item.controller] ??= [];
            grouped[item.controller].push(item.action);
        }
        for (const [controller, actions] of Object.entries(grouped)) {
            console.log(`${controller}Controller:`);
            actions.forEach(action => console.log(`    - ${action}`));
        }
        console.log('\n[NOTE] Method removal is permanently disabled.');
    }
    // ===========================================

    console.log('\n--- Statistics ---');
    console.log(`New: ${report.stats.new}`);
    console.log(`Changed: ${report.stats.changed}`);
    console.log(`Removed: ${report.removed.length}`);

    const reportPath = path.join(process.cwd(), 'artifacts/common/swagger-sync-report.json');
    await fs.mkdir(path.dirname(reportPath), { recursive: true });
    await fs.writeFile(reportPath, JSON.stringify(report, null, 2), 'utf8');
    console.log(`\nReport saved: ${reportPath}`);

    if (FIX_MODE && newMethods.length > 0) {
        console.log('\n[IMPORTANT] Review the changes and test thoroughly!');
    }

    console.log('\n===========================================');
    console.log('Swagger Sync Finished');
    console.log('===========================================');
}

// === Создание нового контроллера из Swagger (с валидацией) ===
async function createControllerFromSwagger(controllerName, swaggerPaths) {
    const controllersDir = path.resolve(process.cwd(), 'Controllers');
    const filePath = path.join(controllersDir, `${controllerName}Controller.js`);

    const actions = [];
    for (const [path, methods] of Object.entries(swaggerPaths)) {
        const [ctrl, action] = path.replace(/^\/+/, '').split('/');
        if (ctrl !== controllerName) continue;
        
        for (const [httpMethod, def] of Object.entries(methods)) {
            const fixedAction = ACTION_NAME_MAPPING[action] || action;
            actions.push({
                action: fixedAction,
                httpMethod,
                description: def.summary || def.description || 'AUTO-GENERATED',
                requiredFields: extractRequiredFieldsFromDef(def)
            });
        }
    }

    const methodsCode = actions.map(({ action, httpMethod, description, requiredFields }) => {
        const methodName = action.charAt(0).toLowerCase() + action.slice(1);
        
        // --- Логика Валидации: Проверяем только обязательные поля И исключаем PinCode ---
        const requiredCheckFields = requiredFields.filter(f => f !== 'PinCode');
        
        let validationConditions = requiredCheckFields
            .map(f => `!payload?.${f}`)
            .join(' || ');

        const requiredNames = requiredFields.join(', ');
        
        let validationCode = '';
        if (validationConditions) {
            validationCode = `\n\t\tif (${validationConditions}) {\n\t\t\tthrow new Error('${requiredCheckFields.join(', ')} are required.');\n\t\t}`;
        }
            
        // --- Логика saveArtifact: Упрощение ключа артефакта ---
        const artifactKey = requiredFields.includes('Id') || requiredFields.includes('Name') ? 'id_or_name' : 'list_or_status';

        return `
    /**
     * ${description} (POST /${controllerName}/${action})
     * @param {object} payload - Object with ${requiredNames || 'Token'}
     * @returns {object} API response
     */
    async ${methodName}(payload) {${validationCode}
        const result = await this.${httpMethod.toLowerCase()}('${action}', payload);
        this.saveArtifact('${methodName}', result, '${artifactKey}');
        return result;
    }`;
    }).join('\n');

    const template = `import BaseController from './BaseController.js';

export class ${controllerName}Controller extends BaseController {
    static CONTROLLER_NAME = '${controllerName}';

    constructor() {
        super();
    }${methodsCode}
}

export default new ${controllerName}Controller();
`;

    await fs.mkdir(controllersDir, { recursive: true });
    await fs.writeFile(filePath, template.trim(), 'utf8');
}

// === Добавление новых методов в существующие контроллеры ===
async function addMissingMethods(grouped, controllers, swaggerPaths) {
    for (const [controllerName, items] of Object.entries(grouped)) {
        const ctrl = controllers[controllerName];
        if (!ctrl) {
            console.warn(`[WARN] Controller ${controllerName} not found!`);
            continue;
        }

        // Создаем бэкап перед изменениями
        if (BACKUP_MODE) {
            await createBackup(ctrl.filePath);
        }

        let content = ctrl.source;
        let addedCount = 0;

        for (const item of items) {
            const action = ACTION_NAME_MAPPING[item.action] || item.action;
            const methodName = action.charAt(0).toLowerCase() + action.slice(1);
            
            const methodExists = new RegExp(`async\\s+${methodName}\\s*\\(`).test(content);
            if (methodExists) {
                console.log(`[SKIP] ${controllerName}.${methodName} already exists`);
                continue;
            }

            const swaggerEndpoint = swaggerPaths[`/${controllerName}/${item.action}`];
            if (!swaggerEndpoint) continue; 
            
            const httpMethod = Object.keys(swaggerEndpoint)[0];
            const def = swaggerEndpoint[httpMethod];
            const description = def.summary || def.description || 'AUTO-GENERATED';
            const requiredFields = extractRequiredFieldsFromDef(def);

            // --- Логика Валидации ---
            const requiredCheckFields = requiredFields.filter(f => f !== 'PinCode');
            
            let validationConditions = requiredCheckFields
                .map(f => `!payload?.${f}`)
                .join(' || ');

            const requiredNames = requiredFields.join(', ');

            let validationCode = '';
            if (validationConditions) {
                validationCode = `\n\t\tif (${validationConditions}) {\n\t\t\tthrow new Error('${requiredCheckFields.join(', ')} are required.');\n\t\t}`;
            }

            // --- Логика saveArtifact ---
            const artifactKey = requiredFields.includes('Id') || requiredFields.includes('Name') ? 'id_or_name' : 'list_or_status';
            
            const methodCode = `
    /**
     * ${description} (POST /${controllerName}/${action})
     * @param {object} payload - Object with ${requiredNames || 'Token'}
     * @returns {object} API response
     */
    async ${methodName}(payload) {${validationCode}
        const result = await this.${httpMethod.toLowerCase()}('${action}', payload);
        this.saveArtifact('${methodName}', result, '${artifactKey}');
        return result;
    }`;

            const lastBraceIndex = content.lastIndexOf('}');
            if (lastBraceIndex === -1) {
                console.error(`[ERROR] Cannot find closing brace in ${controllerName}`);
                continue;
            }

            content = content.slice(0, lastBraceIndex) + methodCode + '\n' + content.slice(lastBraceIndex);
            addedCount++;
            ctrl.apiActions.add(action);
            console.log(`[ADD] ${controllerName}.${methodName}()`);
        }

        if (addedCount > 0) {
            await fs.writeFile(ctrl.filePath, content, 'utf8');
            ctrl.source = content;
            console.log(`[UPDATE] ${controllerName}Controller: ${addedCount} methods added`);
        }
    }
}

// === Создание бэкапа файла ===
async function createBackup(filePath) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupName = `${path.basename(filePath)}.${timestamp}.backup`;
    const backupPath = path.join(BACKUP_DIR, backupName);
    
    await fs.mkdir(BACKUP_DIR, { recursive: true });
    await fs.copyFile(filePath, backupPath);
    console.log(`[BACKUP] Created: ${backupPath}`);
    return backupPath;
}

// === Извлечение обязательных полей из Swagger ===
function extractRequiredFieldsFromDef(def) {
    const required = [];
    if (def.requestBody?.content?.['application/json']?.schema) {
        const schema = def.requestBody.content['application/json'].schema;
        if (schema.required && Array.isArray(schema.required)) {
            return schema.required;
        }
        if (schema.properties) {
            for (const [key, prop] of Object.entries(schema.properties)) {
                if (prop.required) required.push(key);
            }
        }
    }
    return required;
}

// === ЗАПУСК ===
if (process.argv[1] && path.basename(process.argv[1]) === 'SwaggerSync.js') {
    run().catch(err => {
        console.error('\nFatal error:', err.message);
        console.error(err.stack);
        process.exit(1);
    });
}