import fs from 'fs/promises';
import path from 'path';

const CALL_REGEX = /\b(?:this|super)\.(post|get|put|delete|patch|postForm|postFile|getBlob)\(\s*['"`]([^'"`]+)['"`]\s*,/g;
const NAME_REGEX = /static\s+CONTROLLER_NAME\s*=\s*['"`]([^'"`]+)['"`]/;
const ALIAS_REGEX = /static\s+CONTROLLER_ALIAS\s*=\s*['"`]([^'"`]+)['"`]/;
const SWAGGER_SOURCE_REGEX = /static\s+SWAGGER_SOURCE\s*=\s*['"`]([^'"`]+)['"`]/;
const PUBLIC_BASE_REGEX = /extends\s+AbstractPublicApiController\b/;
const METHOD_REGEX = /async\s+(\w+)\s*\([^)]*\)\s*\{/g;

function normalizeSwaggerSource(value) {
  return String(value || 'front').trim().toLowerCase();
}

function detectSwaggerSource(source, fileName) {
  const sourceMatch = SWAGGER_SOURCE_REGEX.exec(source);
  if (sourceMatch) return normalizeSwaggerSource(sourceMatch[1]);

  // Public-контроллеры наследуют SWAGGER_SOURCE, поэтому определяем их без runtime-инициализации.
  if (PUBLIC_BASE_REGEX.test(source) || fileName.startsWith('Public')) {
    return 'public';
  }

  return 'front';
}

function shouldIncludeSource(swaggerSource, requestedSource) {
  if (requestedSource === 'all') return true;
  if (Array.isArray(requestedSource)) {
    return requestedSource.map(normalizeSwaggerSource).includes(swaggerSource);
  }

  return swaggerSource === normalizeSwaggerSource(requestedSource);
}

function buildControllerKey(result, controllerName, controllerAlias, swaggerSource) {
  const baseKey = swaggerSource === 'public'
    ? controllerAlias || `Public${controllerName}`
    : controllerName;
  let key = baseKey;
  let index = 2;

  // Ключ сканера отделен от реального CONTROLLER_NAME, чтобы Public* не затирал Front.
  while (result[key]) {
    key = `${baseKey}#${index}`;
    index++;
  }

  return key;
}

export async function scanControllers(config = {}) {
  const controllersDir = config.controllersDir || path.resolve(process.cwd(), 'Controllers');
  const requestedSource = config.swaggerSource ?? config.source ?? 'front';
  
  try {
    await fs.access(controllersDir);
  } catch {
    console.warn(`[WARN] Controllers directory not found: ${controllersDir}`);
    return {};
  }

  const entries = await fs.readdir(controllersDir, { withFileTypes: true });
  const result = {};

  for (const e of entries) {
    if (
      !e.isFile() ||
      !e.name.endsWith('Controller.js') ||
      e.name === 'BaseController.js' ||
      e.name.startsWith('Abstract')
    ) continue;

    const filePath = path.join(controllersDir, e.name);
    const source = await fs.readFile(filePath, 'utf8');

    const nameMatch = NAME_REGEX.exec(source);
    const controllerName = nameMatch ? nameMatch[1] : e.name.replace('Controller.js', '');
    const aliasMatch = ALIAS_REGEX.exec(source);
    const controllerAlias = aliasMatch ? aliasMatch[1] : '';
    const swaggerSource = detectSwaggerSource(source, e.name);

    if (!shouldIncludeSource(swaggerSource, requestedSource)) continue;

    const apiCalls = [];
    let match;
    CALL_REGEX.lastIndex = 0;
    while ((match = CALL_REGEX.exec(source))) {
      apiCalls.push({ method: match[1], action: match[2] });
    }

    let methods = [];
    METHOD_REGEX.lastIndex = 0;
    while ((match = METHOD_REGEX.exec(source))) {
      methods.push(match[1]);
    }

    const controllerKey = buildControllerKey(result, controllerName, controllerAlias, swaggerSource);

    result[controllerKey] = {
      controllerKey,
      controllerName,
      controllerAlias,
      swaggerSource,
      filePath,
      source,
      apiCalls,
      apiActions: new Set(apiCalls.map(c => c.action)),
      apiCount: apiCalls.length,
      helperCount: methods.filter(name => !apiCalls.some(c => 
        c.action.toLowerCase() === name.toLowerCase()
      ) && name !== 'constructor').length
    };
  }

  return result;
}
