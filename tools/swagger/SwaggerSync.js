import fs from 'fs/promises';
import path from 'path';
import { promisify } from 'util';
import { loadSwagger } from './Loader.js';
import { scanControllers } from './ControllerScanner.js';
import { diffSwaggerWithControllers } from './SwaggerDiff.js';

const FIX_MODE = process.argv.includes('--fix');
const STRICT_MODE = process.argv.includes('--strict');
const BACKUP_MODE = process.argv.includes('--backup');
const DEBUG_MODE = process.argv.includes('--debug');
const REMOVE_MODE = FIX_MODE; 
const SOURCE_ARG = process.argv.find(arg => arg.startsWith('--source=') || arg.startsWith('--swagger-source='));
const SWAGGER_SOURCE = (SOURCE_ARG?.split('=')[1] || 'front').trim().toLowerCase();

const BACKUP_DIR = path.join(process.cwd(), 'artifacts/backups');

const sleep = promisify(setTimeout);

export async function run() {
    if (DEBUG_MODE) {
        console.log('[DEBUG] INIT: Mode active, args:', process.argv.slice(2).join(' '));
    }

    console.log('\n>>> Swagger Sync - Controller Check');
    console.log('========================================');

    const modeString = FIX_MODE ? 'FIX (Add/Update + REMOVE)' : 'CHECK';
    console.log(`Mode: ${modeString}${STRICT_MODE ? ' (STRICT)' : ''}${BACKUP_MODE ? ' (BACKUP)' : ''}${DEBUG_MODE ? ' (DEBUG)' : ''}`);
    console.log(`Swagger source: ${SWAGGER_SOURCE}`);

    const swagger = await loadSwagger();
    // Извлекаем полный объект Swagger для передачи в resolveRef
    const fullSwaggerObj = swagger.swagger || swagger.raw || swagger; 
    const swaggerPaths = fullSwaggerObj.paths;
    
    if (!swaggerPaths) {
        console.error('[ERROR] Invalid Swagger data - no paths found');
        return;
    }

    console.log(`[Swagger] Loaded: ${Object.keys(swaggerPaths).length} paths`);

    // Для Front API public-контроллеры должны быть исключены, иначе совпадающий CONTROLLER_NAME дает ложные diff.
    let controllers = await scanControllers({ swaggerSource: SWAGGER_SOURCE });

    console.log('\n--- Scanning Controllers ---');
    const controllerList = Object.entries(controllers).map(([n, c]) => 
        `  ${n}: ${c.apiCount} API, ${c.helperCount} helpers`
    ).join('\n');
    console.log(controllerList || '  No controllers found');
    console.log(`\nTotal controllers loaded: ${Object.keys(controllers).length}`);

    const { report } = diffSwaggerWithControllers({
        swagger: swaggerPaths,
        fullSwagger: fullSwaggerObj,
        controllers
    });
    
    console.log('\n===========================================');
    console.log('CONTROLLER CHANGES');
    console.log('===========================================');

    const missingControllers = new Set(
        report.new.filter(i => i.action === '**CONTROLLER_MISSING**').map(i => i.controller)
    );

    if (missingControllers.size > 0) {
        console.log(`\n🆕 MISSING CONTROLLERS: ${missingControllers.size}`);
        console.log(`    controllers: ${Array.from(missingControllers).join(', ')}`);
        
        if (FIX_MODE && !STRICT_MODE) {
            console.log('\n[WARNING] Creating new controllers from Swagger (business logic will be missing!)');
            for (const ctrlName of missingControllers) {
                await createControllerFromSwagger(ctrlName, swaggerPaths, fullSwaggerObj); 
                console.log(`[CREATE] ${ctrlName}Controller.js`);
                await sleep(200);
            }
            controllers = await scanControllers({ swaggerSource: SWAGGER_SOURCE });
        } else if (STRICT_MODE) {
            console.log('\n[SKIP] In STRICT mode, missing controllers must be restored manually.');
            console.log('    Run without --strict to auto-generate, or use git:');
            console.log('    git checkout HEAD -- Controllers/<Name>Controller.js');
        }
    }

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
            await addMissingMethods(grouped, controllers, swaggerPaths, fullSwaggerObj); 
        }
    }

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

        if (REMOVE_MODE) { 
            console.log('\n[WARNING] Removing methods from controller files...');
            for (const [controllerName, actions] of Object.entries(grouped)) {
                await removeMethodsFromController(controllerName, actions);
            }
        } else {
            console.log('\n[NOTE] Method removal is disabled. Use --fix to enable removal.');
        }
    }

    console.log('\n--- Statistics ---');
    console.log(`New: ${report.stats.new}`);
    console.log(`Changed: 0 (Manual update logic removed)`); 
    console.log(`Removed: ${report.removed.length}`);

    const reportPath = path.join(process.cwd(), 'artifacts/common/swagger-sync-report.json');
    await fs.mkdir(path.dirname(reportPath), { recursive: true });
    await fs.writeFile(reportPath, JSON.stringify(report, null, 2), 'utf8');
    console.log(`\nReport saved: ${reportPath}`);

    if (FIX_MODE && newMethods.length > 0) {
        console.log('\n[IMPORTANT] Review the newly added changes and test thoroughly!');
    }

    console.log('\n===========================================');
    console.log('Swagger Sync Finished');
    console.log('===========================================');
}

function generateMethodCode(controllerName, action, httpMethod, description, validationFields) {
    const methodName = action.charAt(0).toLowerCase() + action.slice(1);
    
    // Формирование JSDoc
    const requiredNames = validationFields.join(', ');
    const paramText = validationFields.length > 0 
        ? `Object with required fields: ${requiredNames}` 
        : 'Request payload (optional or bodyless)';
        
    let jsDoc = `
    /**
     * ${description} (${httpMethod.toUpperCase()} /${controllerName}/${action})
     * @param {object} payload - ${paramText}
     * @returns {object} API response
     */`;

    // Логика Валидации
    const validationChecks = validationFields.map(field => 
        `!payload?.${field}`
    );
    const validationErrors = validationFields;
    
    let validationCode = '';
    if (validationChecks.length > 0) {
        const validationConditions = validationChecks.join(' || ');
        const errorMessage = validationErrors.join(', ') + (validationErrors.length > 1 ? ' are required.' : ' is required.');

        validationCode = `\n\t\tif (${validationConditions}) {\n\t\t\tthrow new Error('${errorMessage}');\n\t\t}`;
    }
    
    // Логика saveArtifact
    const artifactKey = validationFields.includes('Id') || validationFields.includes('Name') ? 'id_or_name' : 'auto';

    return `${jsDoc}
    async ${methodName}(payload) {${validationCode}
        const result = await this.${httpMethod.toLowerCase()}('${action}', payload);
        this.saveArtifact('${methodName}', result, '${artifactKey}');
        return result;
    }`;
}

async function createControllerFromSwagger(controllerName, swaggerPaths, fullSwagger) {
    const controllersDir = path.resolve(process.cwd(), 'Controllers');
    const filePath = path.join(controllersDir, `${controllerName}Controller.js`);

    const actions = [];
    for (const [path, methods] of Object.entries(swaggerPaths)) {
        const [ctrl, action] = path.replace(/^\/+/, '').split('/');
        if (ctrl !== controllerName) continue;
        
        for (const [httpMethod, def] of Object.entries(methods)) {
            const fixedAction = action;
            const validationFields = extractRequiredFieldsFromDef(def, httpMethod.toLowerCase(), ctrl, fixedAction, fullSwagger); 

            actions.push({
                action: fixedAction,
                httpMethod,
                description: def.summary || def.description || 'AUTO-GENERATED',
                validationFields: validationFields
            });
        }
    }

    const methodsCode = actions.map(({ action, httpMethod, description, validationFields }) => {
        return generateMethodCode(controllerName, action, httpMethod, description, validationFields);
    }).join('\n');

    const template = `import BaseController from './BaseController.js';

export class ${controllerName}Controller extends BaseController {
    static CONTROLLER_NAME = '${controllerName}';

    constructor() {
        super();
    }
${methodsCode}
}

export default new ${controllerName}Controller();
`;

    await fs.mkdir(controllersDir, { recursive: true });
    await fs.writeFile(filePath, template.trim() + '\n', 'utf8');
}

async function addMissingMethods(grouped, controllers, swaggerPaths, fullSwagger) {
    for (const [controllerName, items] of Object.entries(grouped)) {
        const ctrl = controllers[controllerName];
        if (!ctrl) {
            console.warn(`[WARN] Controller ${controllerName} not found!`);
            continue;
        }

        if (BACKUP_MODE) {
            await createBackup(ctrl.filePath);
        }

        let content = ctrl.source;
        let addedCount = 0;

        for (const item of items) {
            const action = item.action;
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
            
            const validationFields = extractRequiredFieldsFromDef(def, httpMethod.toLowerCase(), controllerName, action, fullSwagger); 
            const methodCode = generateMethodCode(controllerName, action, httpMethod, description, validationFields);

            const lastBraceIndex = content.lastIndexOf('}');
            if (lastBraceIndex === -1) {
                console.error(`[ERROR] Cannot find closing brace in ${controllerName}`);
                continue;
            }

            // Вставляем метод с разделителями, чтобы избежать склеивания
            content = content.slice(0, lastBraceIndex) + '\n' + methodCode + '\n' + content.slice(lastBraceIndex);
            addedCount++;
            ctrl.apiActions.add(action);
            console.log(`[ADD] ${controllerName}.${methodName}()`);
        }

        if (addedCount > 0) {
            
            // Удаляем все множественные пустые строки
            content = content.replace(/\n{3,}/g, '\n\n');
            
            // Удаляем лишние пустые строки перед экспортом
            content = content.replace(/}\n{2,}export default/s, '}\n\nexport default');
            
            // Убеждаемся, что файл заканчивается одной новой строкой
            await fs.writeFile(ctrl.filePath, content.trim() + '\n', 'utf8');
            ctrl.source = content;
            console.log(`[UPDATE] ${controllerName}Controller: ${addedCount} methods added`);
        }
    }
}

async function removeMethodsFromController(controllerName, actionsToRemove) {
    const controllersDir = path.resolve(process.cwd(), 'Controllers');
    const filePath = path.join(controllersDir, `${controllerName}Controller.js`);
    
    let content = await fs.readFile(filePath, 'utf8');
    
    if (BACKUP_MODE) {
        await createBackup(filePath);
    }
    
    let removedCount = 0;
    
    // Разбиваем на строки для точного удаления
    const lines = content.split('\n');
    
    for (const action of actionsToRemove) {
        const methodName = action.charAt(0).toLowerCase() + action.slice(1);
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            
            // Нашли сигнатуру метода
            if (line.trim().startsWith(`async ${methodName}(`)) {
                
                // Ищем конец метода по скобкам (endIdx)
                let braceCount = 0;
                let foundOpen = false;
                let endIdx = i;
                
                for (let j = i; j < lines.length; j++) {
                    const currLine = lines[j];
                    
                    // Считаем скобки
                    for (const char of currLine) {
                        if (char === '{') {
                            braceCount++;
                            foundOpen = true;
                        } else if (char === '}') {
                            braceCount--;
                        }
                    }
                    
                    if (foundOpen && braceCount === 0) {
                        endIdx = j;
                        break;
                    }
                }
                
                // Ищем начало блока (JSDoc или сигнатура метода) (startIdx)
                let startIdx = i;
                
                // Смотрим назад на JSDoc
                if (i > 0 && lines[i - 1].trim() === '*/') {
                    for (let j = i - 1; j >= 0; j--) {
                        if (lines[j].trim().startsWith('/**')) {
                            startIdx = j;
                            break;
                        }
                    }
                }
                
                const finalStartIdx = startIdx; 

                // Ищем конец блока, включая все последующие пустые строки
                let finalEndIdx = endIdx; 
                
                for (let j = endIdx + 1; j < lines.length; j++) {
                    if (lines[j].trim() === '') {
                        finalEndIdx = j;
                    } else {
                        break;
                    }
                }
                
                // Удаляем диапазон: от finalStartIdx до finalEndIdx включительно
                if (endIdx >= finalStartIdx) {
                    
                    // Количество удаляемых элементов = (finalEndIdx - finalStartIdx) + 1
                    const spliceCount = finalEndIdx - finalStartIdx + 1;
                    
                    lines.splice(finalStartIdx, spliceCount); 
                    removedCount++;
                    console.log(`  [REMOVE] ${controllerName}.${methodName}()`);
                    break;
                }
            }
        }
    }
    
    // Собираем строки обратно
    content = lines.join('\n');
    
    // Удаляем лишние пустые строки (более двух, оставшиеся после удаления)
    content = content.replace(/\n{3,}/g, '\n\n');
    
    // Обеспечиваем наличие EOL в конце файла
    await fs.writeFile(filePath, content.trim() + '\n', 'utf8');
    console.log(`[UPDATE] ${controllerName}Controller: ${removedCount} methods removed`);
}

async function createBackup(filePath) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupName = `${path.basename(filePath)}.${timestamp}.backup`;
    const backupPath = path.join(BACKUP_DIR, backupName);
    
    await fs.mkdir(BACKUP_DIR, { recursive: true });
    await fs.copyFile(filePath, backupPath);
    console.log(`[BACKUP] Created: ${backupPath}`);
    return backupPath;
}

function resolveRef(ref, fullSwagger) {
    if (!ref || !fullSwagger) return null;
    
    // Определяем корневой объект для поиска, учитывая обертки
    let root = fullSwagger.swagger || fullSwagger.raw || fullSwagger;
    
    const pathSegments = ref.replace(/^#\//, '').split('/'); 
    let current = root;

    for (const segment of pathSegments) {
        const key = decodeURIComponent(segment);
        if (current && current[key]) {
            current = current[key];
        } else {
            return null;
        }
    }
    return current;
}

function extractRequiredFieldsFromDef(def, httpMethod, controllerName = '', actionName = '', fullSwagger = {}) {
    if (DEBUG_MODE) {
        console.log(`\n[DEBUG] ENTRY: ${controllerName}/${actionName}`);
    }
    
    let validationFields = [];
    const isPostOrPut = ['post', 'put', 'patch'].includes(httpMethod);
    
    if (def.requestBody?.content?.['application/json']?.schema) {
        let schema = def.requestBody.content['application/json'].schema;
        
        if (schema?.$ref) {
            if (DEBUG_MODE) {
                console.log('[DEBUG] REF:', schema.$ref);
            }
            const resolvedSchema = resolveRef(schema.$ref, fullSwagger);
            if (resolvedSchema) {
                schema = resolvedSchema;
            } else if (DEBUG_MODE) {
                console.log('[DEBUG] REF: Failed to resolve');
            }
        }
        
        let allProperties = schema.properties || {};
        
        // Обработка случая, когда схема — это сами свойства
        if (Object.keys(allProperties).length === 0 && Object.keys(schema).length > 0) {
            allProperties = schema;
        } else if (schema.allOf && Array.isArray(schema.allOf)) {
            // Обработка allOf (слияние свойств)
            for (const item of schema.allOf) {
                if (item.properties) {
                    Object.assign(allProperties, item.properties);
                } else if (!item.$ref && Object.keys(item).length > 0) {
                    Object.assign(allProperties, item);
                }
            }
        }
        
        const propKeys = Object.keys(allProperties).filter(key => 
            key !== '$ref' && key !== 'type' && key !== 'format' && key !== 'description'
        );
        
        // Собираем поля из массива 'required' на уровне схемы
        if (schema.required && Array.isArray(schema.required)) {
            validationFields.push(...schema.required);
        }
        
        // Собираем обязательные поля из свойств (required: true)
        for (const key of propKeys) {
            const prop = allProperties[key];
            if (prop?.required) {
                validationFields.push(key);
            }
        }

        if (isPostOrPut) {
            // Token и PinCode
            if (propKeys.includes('Token') && !validationFields.includes('Token')) {
                validationFields.push('Token');
            }
            if (propKeys.includes('PinCode') && !validationFields.includes('PinCode')) {
                validationFields.push('PinCode');
            }
        }

        validationFields = Array.from(new Set(validationFields));
        const customOrder = ['Token', 'PinCode', 'MerchantId', 'Currency'];
        validationFields.sort((a, b) => {
            const indexA = customOrder.indexOf(a);
            const indexB = customOrder.indexOf(b);
            
            if (indexA === -1 && indexB === -1) return a.localeCompare(b); // Оба не специальные
            if (indexA === -1) return 1; 
            if (indexB === -1) return -1;
            return indexA - indexB; // Оба специальные
        });

    } else if (DEBUG_MODE) {
        console.log('[DEBUG] SKIP: No schema for', `${controllerName}/${actionName}`);
    }
    
    if (DEBUG_MODE) {
        console.log('[DEBUG] RESULT:', `${controllerName}/${actionName} →`, validationFields);
    }
    
    return validationFields;
}

if (process.argv[1] && path.basename(process.argv[1]) === 'SwaggerSync.js') {
    run().catch(err => {
        console.error('\nFatal error:', err.message);
        console.error(err.stack);
        process.exit(1);
    });
}
