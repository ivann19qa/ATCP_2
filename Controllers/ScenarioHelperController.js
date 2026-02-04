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
      if ('$ne' in expected) {
        // Для "$ne: null" считаем валидным только заполненное значение (не null/undefined/пустая строка).
        if (expected.$ne === null) return actual !== null && actual !== undefined && actual !== '';
        return actual !== expected.$ne;
      }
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
      debug = false,
      debugSampleSize = 5,
      pageField = 'Page',
      countField = 'Count',
      startPage = 1,
      pageSize = 20,
      maxPages = 20,
      stopOnShortPage = true,
      stopWhenFound = true,
      includeRawResponses = false,
      retryAttempts = 1,
      retryDelayMs = 1000,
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
    const normalizedAttempts = Math.max(1, Number(retryAttempts) || 1);
    const attemptDelay = Math.max(0, Number(retryDelayMs) || 0);
    // Debug is used for scenario troubleshooting to capture the match and a small sample of items.
    const debugEnabled = Boolean(debug);
    const debugLimit =
      Number(debugSampleSize) > 0 ? Math.min(50, Number(debugSampleSize)) : 5;
    const debugAttempts = debugEnabled ? [] : undefined;
    let attemptsUsed = 0;
    let currentPage = Number(startPage) || 1;
    let iterations = 0;
    let matchedItem = null;
    const aggregatedItems = [];
    const collectedResponses = includeRawResponses ? [] : undefined;

    for (let attempt = 1; attempt <= normalizedAttempts; attempt++) {
      attemptsUsed = attempt;
      currentPage = Number(startPage) || 1;
      let itemsOnAttempt = [];
      let matchedOnAttempt = null;
      let pagesOnAttempt = 0;
      const attemptResponses = includeRawResponses ? [] : undefined;

      while (pagesOnAttempt < maxIterations) {
        const requestBody = deepClone(baseBody);
        if (pageField) requestBody[pageField] = currentPage;
        if (countField && perPage) requestBody[countField] = perPage;

        if (debugEnabled) {
          // Store a sanitized snapshot of the request without sensitive fields.
          const debugRequest = deepClone(requestBody);
          if (debugRequest && typeof debugRequest === 'object') {
            delete debugRequest.Token;
            delete debugRequest.PinCode;
          }
          debugAttempts.push({
            attempt,
            page: currentPage,
            request: debugRequest,
          });
        }

        const response = await callable.call(targetController, requestBody);
        if (includeRawResponses) {
          attemptResponses.push({ attempt, page: currentPage, response });
        }

        const pageItems = this._extractItems(response, listPath);
        if (Array.isArray(pageItems)) {
          itemsOnAttempt = itemsOnAttempt.concat(pageItems);
          if (!matchedOnAttempt && match) {
            matchedOnAttempt = pageItems.find(item => matchesCriteria(item, match)) || null;
          }
          if (debugEnabled) {
            const tail = debugAttempts[debugAttempts.length - 1];
            if (tail) {
              tail.itemsCount = pageItems.length;
              tail.sample = pageItems.slice(0, debugLimit).map(item => ({
                Id: item?.Id,
                Type: item?.Type,
                Status: item?.Status,
                TxId: item?.TxId,
                DestinationAddress: item?.DestinationAddress,
                SenderAddressesStr: item?.SenderAddressesStr,
                AmountMinusCommission: item?.AmountMinusCommission,
                OrderType: item?.OrderType,
              }));
            }
          }
        }

        iterations++;
        pagesOnAttempt++;
        const reachedEnd =
          !Array.isArray(pageItems) || perPage <= 0 || pageItems.length < perPage;

        if ((matchedOnAttempt && stopWhenFound) || (reachedEnd && stopOnShortPage)) break;
        currentPage++;
      }

      aggregatedItems.length = 0;
      aggregatedItems.push(...itemsOnAttempt);
      if (!matchedItem && matchedOnAttempt) {
        matchedItem = matchedOnAttempt;
      }

      if (includeRawResponses && attemptResponses) {
        collectedResponses.push(...attemptResponses);
      }

      if (matchedItem) break;
      if (attempt < normalizedAttempts && attemptDelay > 0) {
        await new Promise(resolve => setTimeout(resolve, attemptDelay));
      }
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
      AttemptsUsed: attemptsUsed,
      AttemptsLimit: normalizedAttempts,
      Responses: collectedResponses,
      Debug: debugEnabled
        ? {
            match,
            attempts: debugAttempts,
          }
        : undefined,
    };
  }

  async echo(payload = {}) {
    // Возвращаем входной payload для отчётности/отладки сценария.
    return deepClone(payload);
  }

  _extractItems(response, listPath) {
    if (!response) return [];
    const roots = [response];
    if (response && typeof response === 'object') {
      if (response.response) roots.push(response.response);
      if (response.data) roots.push(response.data);
    }
    for (const root of roots) {
      const data = getByPath(root, listPath);
      if (Array.isArray(data)) return data;
    }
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
