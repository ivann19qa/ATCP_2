import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function deepClone(value) {
  if (value === null || value === undefined) return {};
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return { ...value };
  }
}

function getByPath(source, targetPath, defaultValue = undefined) {
  if (!targetPath) return source ?? defaultValue;
  return String(targetPath)
    .split('.')
    .reduce(
      (acc, part) =>
        acc !== undefined && acc !== null && part in Object(acc) ? acc[part] : undefined,
      source
    ) ?? defaultValue;
}

function matchesCriteria(item, criteria = {}) {
  if (!criteria || typeof criteria !== 'object') return true;
  return Object.entries(criteria).every(([key, expected]) => {
    const actual = getByPath(item, key);

    if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
      if (Array.isArray(expected.$in)) return expected.$in.includes(actual);
      if ('$ne' in expected) return actual !== expected.$ne;
      if (expected.$contains)
        return typeof actual === 'string' && String(actual).includes(expected.$contains);
      return actual === expected;
    }

    if (Array.isArray(expected)) return expected.includes(actual);
    return actual === expected;
  });
}

export class ScenarioHelperController {
  static CONTROLLER_NAME = 'ScenarioHelper';

  constructor() {}

  async paginatedList(payload = {}) {
    const {
      controller,
      method,
      listPath,
      baseBody = {},
      match = null,
      pageField = 'Page',
      countField = 'Count',
      startPage = 1,
      pageSize = 20,
      maxPages = 20,
      stopOnShortPage = true,
      stopWhenFound = true,
      includeRawResponses = false,
    } = payload || {};

    if (!controller) throw new Error('controller field is required.');
    if (!method) throw new Error('method field is required.');
    if (!listPath) throw new Error('listPath field is required.');

    const targetController = await this._loadControllerInstance(controller);
    const callable = targetController?.[method];
    if (typeof callable !== 'function') {
      throw new Error(`Method ${method} is not available on controller ${controller}.`);
    }

    const perPage =
      Number(pageSize) > 0
        ? Number(pageSize)
        : Number(baseBody?.[countField]) > 0
        ? Number(baseBody[countField])
        : 20;
    const maxIterations = Math.max(1, Number(maxPages) || 1);
    let currentPage = Number(startPage) || 1;
    let iterations = 0;
    let matchedItem = null;
    const aggregatedItems = [];
    const collectedResponses = includeRawResponses ? [] : undefined;

    while (iterations < maxIterations) {
      const requestBody = deepClone(baseBody);
      if (pageField) requestBody[pageField] = currentPage;
      if (countField && perPage) requestBody[countField] = perPage;

      const response = await callable.call(targetController, requestBody);
      if (includeRawResponses) collectedResponses.push({ page: currentPage, response });

      const pageItems = this._extractItems(response, listPath);
      if (Array.isArray(pageItems)) {
        aggregatedItems.push(...pageItems);
        if (!matchedItem && match) {
          matchedItem = pageItems.find(item => matchesCriteria(item, match)) || null;
        }
      }

      iterations++;
      const reachedEnd =
        !Array.isArray(pageItems) ||
        perPage <= 0 ||
        pageItems.length < perPage;

      if ((matchedItem && stopWhenFound) || (reachedEnd && stopOnShortPage)) break;
      currentPage++;
    }

    return {
      Controller: controller,
      Method: method,
      Matched: Boolean(matchedItem),
      MatchedItem: matchedItem,
      Items: aggregatedItems,
      ItemsCount: aggregatedItems.length,
      PagesFetched: iterations,
      PageSizeUsed: perPage,
      Responses: collectedResponses,
    };
  }

  _extractItems(response, listPath) {
    if (!response) return [];
    const data = getByPath(response, listPath);
    if (Array.isArray(data)) return data;
    return [];
  }

  async _loadControllerInstance(controllerName) {
    const cleanName = String(controllerName).replace(/\.js$/i, '').trim();
    if (!cleanName) throw new Error('Invalid controller name provided.');
    const filePath = path.join(__dirname, `${cleanName}.js`);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Controller file not found for ${cleanName}.`);
    }
    const module = await import(pathToFileURL(filePath));
    const instance = module.default;
    if (!instance) {
      throw new Error(`Controller instance is not available for ${cleanName}.`);
    }
    return instance;
  }
}

export default new ScenarioHelperController();
