import fs from 'fs/promises';
import path from 'path';

const CALL_REGEX = /\bthis\.(post|get|put|delete|patch|postForm|postFile|getBlob)\(\s*['"`]([^'"`]+)['"`]\s*,/g;
const NAME_REGEX = /static\s+CONTROLLER_NAME\s*=\s*['"`]([^'"`]+)['"`]/;
const METHOD_REGEX = /async\s+(\w+)\s*\([^)]*\)\s*\{/g;

export async function scanControllers(config = {}) {
  const controllersDir = config.controllersDir || path.resolve(process.cwd(), 'Controllers');
  
  try {
    await fs.access(controllersDir);
  } catch {
    console.warn(`[WARN] Controllers directory not found: ${controllersDir}`);
    return {};
  }

  const entries = await fs.readdir(controllersDir, { withFileTypes: true });
  const result = {};

  for (const e of entries) {
    if (!e.isFile() || !e.name.endsWith('Controller.js') || e.name === 'BaseController.js') continue;

    const filePath = path.join(controllersDir, e.name);
    const source = await fs.readFile(filePath, 'utf8');

    const nameMatch = NAME_REGEX.exec(source);
    const controllerName = nameMatch ? nameMatch[1] : e.name.replace('Controller.js', '');

    const apiCalls = [];
    let match;
    while ((match = CALL_REGEX.exec(source))) {
      apiCalls.push({ method: match[1], action: match[2] });
    }

    let methods = [];
    while ((match = METHOD_REGEX.exec(source))) {
      methods.push(match[1]);
    }

    result[controllerName] = {
      controllerName,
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