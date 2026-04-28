export function diffSwaggerWithControllers({ swagger, controllers }) {
    const report = {
        new: [],
        changed: [],
        removed: [],
        stats: { new: 0, changed: 0, removed: 0 }
    };

    // === 1. Собираем эндпоинты из Swagger ===
    const swaggerEndpoints = {};
    for (const [rawPath, methods] of Object.entries(swagger || {})) {
        for (const [httpMethod, def] of Object.entries(methods || {})) {
            const parts = rawPath.replace(/^\/+/, '').split('/');
            if (parts.length < 2) continue;
            const [controller, action] = parts;
            
            swaggerEndpoints[`${controller}/${action}`] = {
                httpMethod,
                parameters: extractSwaggerParameters(def),
                description: def.summary || def.description || '',
                requiredFields: extractRequiredFields(def)
            };
        }
    }

    // === 2. Проверяем отсутствующие контроллеры ===
    const swaggerControllers = new Set();
    for (const key of Object.keys(swaggerEndpoints)) {
        swaggerControllers.add(key.split('/')[0]);
    }

    const existingControllerNames = new Set(
        Object.values(controllers).map(ctrl => ctrl.controllerName)
    );
    for (const ctrlName of swaggerControllers) {
        if (!existingControllerNames.has(ctrlName)) {
            report.new.push({ 
                controller: ctrlName, 
                action: '**CONTROLLER_MISSING**',
                isNewController: true
            });
            report.stats.new++;
        }
    }

    // === 3. Сравниваем существующие контроллеры ===
    for (const [name, ctrl] of Object.entries(controllers)) {
        const controllerName = ctrl.controllerName || name;
        const swaggerActions = new Set();
        
        // Новые методы
        for (const [key, swaggerInfo] of Object.entries(swaggerEndpoints)) {
            const [ctrlName, action] = key.split('/');
            if (ctrlName !== controllerName) continue;
            
            swaggerActions.add(action);
            
            if (!ctrl.apiActions.has(action)) {
                report.new.push({ 
                    controller: controllerName,
                    controllerKey: ctrl.controllerKey || name,
                    action,
                    swaggerInfo,
                    isNewController: false
                });
                report.stats.new++;
            }
        }

        // Удаленные методы
        for (const action of ctrl.apiActions) {
            if (!swaggerActions.has(action)) {
                report.removed.push({
                    controller: controllerName,
                    controllerKey: ctrl.controllerKey || name,
                    action
                });
                report.stats.removed++;
            }
        }
    }

    return { report };
}

// === Извлечение параметров из Swagger ===
function extractSwaggerParameters(def) {
    const parameters = [];
    
    if (def.parameters) {
        for (const param of def.parameters) {
            parameters.push({
                name: param.name,
                type: param.schema?.type || param.type || 'unknown',
                required: param.required || false,
                in: param.in
            });
        }
    }
    
    if (def.requestBody?.content?.['application/json']?.schema) {
        const schema = def.requestBody.content['application/json'].schema;
        parameters.push({
            name: 'requestBody',
            type: schema.type || 'object',
            required: def.requestBody.required || false,
            in: 'body'
        });
    }
    
    return parameters;
}

// === Извлечение обязательных полей ===
function extractRequiredFields(def) {
    const required = [];
    
    if (def.requestBody?.content?.['application/json']?.schema?.properties) {
        const props = def.requestBody.content['application/json'].schema.properties;
        for (const [key, value] of Object.entries(props)) {
            if (value.required || def.requestBody.content['application/json'].schema.required?.includes(key)) {
                required.push(key);
            }
        }
    }
    
    return required;
}
