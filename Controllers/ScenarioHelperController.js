import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { executeDbQuery } from '../lib/db/mariadb.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BALANCE_OVERRIDE_STORE_KEY = '__BALANCE_OVERRIDE_ADDRESSES__';

function getBalanceOverrideStore() {
  if (!globalThis[BALANCE_OVERRIDE_STORE_KEY]) {
    // Комментарий: храним уникальные адреса с подменённым балансом в пределах одного сценария.
    globalThis[BALANCE_OVERRIDE_STORE_KEY] = new Map();
  }
  return globalThis[BALANCE_OVERRIDE_STORE_KEY];
}

function isBalanceUpdateStatement(sql) {
  if (!sql) return false;
  const normalized = String(sql).toLowerCase();
  return normalized.includes('update addresses') && normalized.includes(' set ') && normalized.includes('balance');
}

function getAddressIdParamIndex(sql) {
  if (!sql) return null;
  const normalized = String(sql);
  const match = normalized.match(/where\s+[`.\w]*id\s*=\s*\?/i);
  if (!match || match.index === undefined || match.index === null) return null;
  const before = normalized.slice(0, match.index);
  const placeholders = before.match(/\?/g) || [];
  return placeholders.length;
}

function resolveMerchantName(row) {
  return (
    row?.MerchantName ??
    row?.Merchant ??
    row?.MerchantTitle ??
    row?.MerchantLabel ??
    null
  );
}

function resolveCurrencySymbol(row) {
  return (
    row?.CurrencySymbol ??
    row?.Currency ??
    row?.Symbol ??
    row?.CurrencyCode ??
    null
  );
}

async function loadAddressSnapshotById(addressId, { db, useSsh } = {}) {
  const queries = [
    'SELECT v.Id, v.Address, v.MerchantId, v.CurrencyId, v.CurrencySymbol, v.MerchantName FROM addressesview v WHERE v.Id = ? LIMIT 1',
    'SELECT v.Id, v.Address, v.MerchantId, v.CurrencyId, v.CurrencySymbol FROM addressesview v WHERE v.Id = ? LIMIT 1',
    'SELECT v.Id, v.Address, v.MerchantId, v.CurrencyId FROM addressesview v WHERE v.Id = ? LIMIT 1',
    'SELECT a.Id, a.Address, a.MerchantId, a.CurrencyId FROM addresses a WHERE a.Id = ? LIMIT 1',
  ];

  for (const query of queries) {
    try {
      const { rows } = await executeDbQuery({ sql: query, params: [addressId], db, useSsh });
      const row = Array.isArray(rows) ? rows[0] : null;
      if (row) return row;
    } catch {
      // Комментарий: пробуем следующий вариант, если представление/колонки недоступны.
    }
  }
  return null;
}

async function recordBalanceOverrideAddress(addressId, { db, useSsh } = {}) {
  const idKey = addressId !== undefined && addressId !== null ? String(addressId).trim() : '';
  if (!idKey) return;

  const store = getBalanceOverrideStore();
  if (store.has(idKey)) return;

  try {
    const row = await loadAddressSnapshotById(addressId, { db, useSsh });
    const merchantName = resolveMerchantName(row);
    const currencySymbol = resolveCurrencySymbol(row);
    const rawId = row?.Id ?? addressId;
    const normalizedId = typeof rawId === 'bigint' ? rawId.toString() : rawId;
    const record = {
      AddressId: normalizedId,
      Address: row?.Address ?? null,
      Currency: currencySymbol || (row?.CurrencyId ? `Currency #${row.CurrencyId}` : null),
      Merchant: merchantName || (row?.MerchantId ? `Merchant #${row.MerchantId}` : null),
    };
    store.set(idKey, record);
  } catch {
    // Комментарий: запись баланса не должна ломать основной сценарий.
  }
}

function deepClone(value) {
  if (value === null || value === undefined) return {};
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return { ...value };
  }
}

function stripInternalScenarioFields(value) {
  if (!value || typeof value !== 'object') return value;

  if (Array.isArray(value)) {
    value.forEach(item => stripInternalScenarioFields(item));
    return value;
  }

  delete value.__meta;
  delete value.__skipPinCode;

  for (const nestedValue of Object.values(value)) {
    stripInternalScenarioFields(nestedValue);
  }

  return value;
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
      if ('$gt' in expected || '$gte' in expected || '$lt' in expected || '$lte' in expected) {
        // Числовые сравнения для фильтрации (например, Balance/RiskScore).
        const actualNum = Number(actual);
        if (Number.isNaN(actualNum)) return false;
        if ('$gt' in expected && !(actualNum > Number(expected.$gt))) return false;
        if ('$gte' in expected && !(actualNum >= Number(expected.$gte))) return false;
        if ('$lt' in expected && !(actualNum < Number(expected.$lt))) return false;
        if ('$lte' in expected && !(actualNum <= Number(expected.$lte))) return false;
        return true;
      }
      if (expected.$contains)
        return typeof actual === 'string' && String(actual).includes(expected.$contains);
      return actual === expected;
    }

    if (Array.isArray(expected)) return expected.includes(actual);
    return actual === expected;
  });
}

function buildKeyMap(obj) {
  if (!obj || typeof obj !== 'object') return {};
  const map = {};
  for (const key of Object.keys(obj)) {
    map[String(key).toLowerCase()] = key;
  }
  return map;
}

function getFieldValue(obj, field, keyMap, caseInsensitive) {
  if (!obj || typeof obj !== 'object') return undefined;
  if (field && String(field).includes('.')) {
    return getByPath(obj, field);
  }
  if (Object.prototype.hasOwnProperty.call(obj, field)) return obj[field];
  if (caseInsensitive) {
    const resolved = keyMap[String(field).toLowerCase()];
    if (resolved !== undefined) return obj[resolved];
  }
  return undefined;
}

function normalizeComparable(value, options = {}) {
  const mode = typeof options.mode === 'string' ? options.mode.toLowerCase() : 'string';
  const nullAsEmpty = options.nullAsEmpty !== false;
  const trimStrings = options.trimStrings !== false;

  if (mode === 'none') return value;
  if (mode === 'number') {
    if (value === null || value === undefined || value === '') return null;
    const num = Number(value);
    return Number.isNaN(num) ? value : num;
  }

  if (value === null || value === undefined) return nullAsEmpty ? '' : null;
  const str = String(value);
  return trimStrings ? str.trim() : str;
}

function normalizeSortRules(sortBy, sortDirection) {
  if (!sortBy) return [];
  const rules = [];
  const pushRule = rule => {
    if (!rule) return;
    const field = rule.field ?? rule.path ?? rule.key ?? rule.name;
    if (!field) return;
    rules.push({
      field,
      direction: String(rule.direction || rule.dir || sortDirection || 'ASC').toUpperCase(),
      mode: rule.mode || rule.normalize || 'string',
    });
  };
  if (Array.isArray(sortBy)) {
    sortBy.forEach(entry => pushRule(entry));
  } else if (typeof sortBy === 'string') {
    pushRule({ field: sortBy, direction: sortDirection || 'ASC' });
  } else if (typeof sortBy === 'object') {
    pushRule(sortBy);
  }
  return rules;
}

function compareByRules(a, b, rules = []) {
  for (const rule of rules) {
    const direction = rule.direction === 'DESC' ? -1 : 1;
    const left = normalizeComparable(getByPath(a, rule.field), { mode: rule.mode });
    const right = normalizeComparable(getByPath(b, rule.field), { mode: rule.mode });
    const leftMissing = left === null || left === undefined || left === '';
    const rightMissing = right === null || right === undefined || right === '';
    if (leftMissing && rightMissing) continue;
    if (leftMissing) return 1;
    if (rightMissing) return -1;
    if (left > right) return 1 * direction;
    if (left < right) return -1 * direction;
  }
  return 0;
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
      exclude = null,
      pluckField = null,
      selectBest = false,
      sortBy = null,
      sortDirection = null,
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

    const sortRules = normalizeSortRules(sortBy, sortDirection);
    const useBestSelection = Boolean(selectBest || sortRules.length > 0 || exclude);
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
    let pluckedItems = null;
    const collectedResponses = includeRawResponses ? [] : undefined;
    let lastError = null;

    for (let attempt = 1; attempt <= normalizedAttempts; attempt++) {
      attemptsUsed = attempt;
      currentPage = Number(startPage) || 1;
      let itemsOnAttempt = [];
      let matchedOnAttempt = null;
      let pagesOnAttempt = 0;
      let hadError = false;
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

        let response;
        try {
          response = await callable.call(targetController, requestBody);
        } catch (err) {
          // Прерываем попытку при сетевой ошибке и даём шанс следующей.
          lastError = err;
          hadError = true;
          break;
        }
        if (includeRawResponses) {
          attemptResponses.push({ attempt, page: currentPage, response });
        }

        const pageItems = this._extractItems(response, listPath);
        if (Array.isArray(pageItems)) {
          itemsOnAttempt = itemsOnAttempt.concat(pageItems);
          if (!matchedOnAttempt && match) {
            matchedOnAttempt =
              pageItems.find(
                item => matchesCriteria(item, match) && (!exclude || !matchesCriteria(item, exclude))
              ) || null;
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

        if (
          (!useBestSelection && matchedOnAttempt && stopWhenFound) ||
          (reachedEnd && stopOnShortPage)
        ) {
          break;
        }
        currentPage++;
      }

      if (hadError) {
        if (attempt < normalizedAttempts && attemptDelay > 0) {
          await new Promise(resolve => setTimeout(resolve, attemptDelay));
        }
        if (attempt < normalizedAttempts) {
          continue;
        }
        throw lastError;
      }

      aggregatedItems.length = 0;
      aggregatedItems.push(...itemsOnAttempt);
      if (useBestSelection) {
        // Итоговый выбор после фильтра и сортировки, чтобы взять "лучший" элемент.
        let candidates = aggregatedItems.slice();
        if (match) candidates = candidates.filter(item => matchesCriteria(item, match));
        if (exclude) candidates = candidates.filter(item => !matchesCriteria(item, exclude));
        if (sortRules.length) candidates.sort((a, b) => compareByRules(a, b, sortRules));
        matchedItem = candidates[0] || null;
      } else if (!matchedItem && matchedOnAttempt) {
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

    if (pluckField) {
      // Формируем список значений по полю, чтобы сценарии обходились без лямбд в шаблонах.
      let pluckCandidates = aggregatedItems.slice();
      if (match) pluckCandidates = pluckCandidates.filter(item => matchesCriteria(item, match));
      if (exclude) pluckCandidates = pluckCandidates.filter(item => !matchesCriteria(item, exclude));
      if (sortRules.length) pluckCandidates.sort((a, b) => compareByRules(a, b, sortRules));
      pluckedItems = pluckCandidates
        .map(item => getByPath(item, pluckField))
        .filter(value => value !== undefined && value !== null && value !== '');
    }

    return {
      Controller: controller,
      Method: method,
      Matched: Boolean(matchedItem),
      MatchedItem: matchedItem,
      Items: aggregatedItems,
      ItemsCount: aggregatedItems.length,
      PluckedItems: pluckedItems,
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

  async callWithRetry(payload = {}) {
    const {
      controller,
      method,
      baseBody = null,
      body = null,
      requestBody = null,
      retryAttempts = 1,
      retryDelayMs = 1000,
      retryOnStatusError = true,
      captureErrorResponse = false,
      wrapResponseField = null,
    } = payload || {};

    if (!controller) throw new Error('controller field is required.');
    if (!method) throw new Error('method field is required.');

    const targetController = await this._loadControllerInstance(controller);
    const callable = targetController?.[method];
    if (typeof callable !== 'function') {
      throw new Error(`Method ${method} is not available on controller ${controller}.`);
    }

    const normalizedAttempts = Math.max(1, Number(retryAttempts) || 1);
    const attemptDelay = Math.max(0, Number(retryDelayMs) || 0);
    const basePayload = baseBody ?? body ?? requestBody ?? {};
    const wrapResponse = response => {
      const fieldName =
        typeof wrapResponseField === 'string' ? wrapResponseField.trim() : '';
      if (!fieldName) return response;
      return { [fieldName]: response };
    };
    let lastError = null;
    let lastResponse = null;

    for (let attempt = 1; attempt <= normalizedAttempts; attempt += 1) {
      const requestPayload = deepClone(basePayload);
      // Прокидываем auth/meta из wrapper-пэйлоада, чтобы ретраи использовали те же параметры.
      if (payload && typeof payload === 'object') {
        if (payload.Token && !requestPayload.Token) requestPayload.Token = payload.Token;
        if (payload.PinCode && !requestPayload.PinCode) requestPayload.PinCode = payload.PinCode;
        if (payload.__skipPinCode && !requestPayload.__skipPinCode) {
          requestPayload.__skipPinCode = true;
        }
        if (payload.__meta && typeof payload.__meta === 'object' && !requestPayload.__meta) {
          requestPayload.__meta = { ...payload.__meta };
        }
      }

      try {
        const response = await callable.call(targetController, requestPayload);
        lastResponse = response;
        if (!retryOnStatusError) return wrapResponse(response);
        const statusValue =
          response?.Status ??
          response?.status ??
          response?.response?.Status ??
          response?.response?.status;
        if (typeof statusValue === 'string' && statusValue.trim().toLowerCase() === 'error') {
          lastError = new Error(
            response?.ErrorMessage ||
              response?.response?.ErrorMessage ||
              'Получен Status=Error при вызове контроллера.'
          );
          if (captureErrorResponse && attempt >= normalizedAttempts) {
            return wrapResponse(response);
          }
        } else {
          return wrapResponse(response);
        }
      } catch (err) {
        if (captureErrorResponse && attempt >= normalizedAttempts) {
          if (err?.data !== undefined) return wrapResponse(err.data);
          if (err?.response?.data !== undefined) return wrapResponse(err.response.data);
          return wrapResponse({
            Status: 'Error',
            ErrorCode: err?.code || null,
            ErrorMessage: err?.message || 'Unknown controller error.',
            Error: {
              Code: err?.code || null,
              Message: err?.message || 'Unknown controller error.',
            },
          });
        }
        lastError = err;
      }

      if (attempt < normalizedAttempts && attemptDelay > 0) {
        await new Promise(resolve => setTimeout(resolve, attemptDelay));
      }
    }

    if (lastError) throw lastError;
    return wrapResponse(lastResponse ?? {});
  }

  async dbQuery(payload = {}) {
    const {
      sql,
      sqlFile = null,
      splitStatements = false,
      params = [],
      match = null,
      limit = null,
      single = false,
      useSsh,
      db = null,
      debug = false,
      retryAttempts = 1,
      retryDelayMs = 1000,
      monitor = null,
    } = payload || {};

    let resolvedSql = sql;
    if ((!resolvedSql || typeof resolvedSql !== 'string') && sqlFile) {
      if (typeof sqlFile !== 'string') {
        throw new Error('sqlFile field must be a string.');
      }
      const sqlPath = path.isAbsolute(sqlFile)
        ? sqlFile
        : path.resolve(process.cwd(), sqlFile);
      // Комментарий: читаем SQL-скрипт из файла, чтобы не раздувать сценарии.
      if (!fs.existsSync(sqlPath)) {
        throw new Error(`sqlFile not found: ${sqlPath}`);
      }
      resolvedSql = fs.readFileSync(sqlPath, 'utf8');
    }

    if (!resolvedSql || typeof resolvedSql !== 'string') {
      throw new Error('sql or sqlFile field is required.');
    }

    if (monitor && typeof monitor === 'object') {
      // Расширенный мониторинг для SQL-проверки (используется в специфичных сценариях).
      return this._dbQueryMonitor({
        sql: resolvedSql,
        params,
        match,
        limit,
        single,
        useSsh,
        db,
        debug,
        monitor,
      });
    }

    const normalizedAttempts = Math.max(1, Number(retryAttempts) || 1);
    const attemptDelay = Math.max(0, Number(retryDelayMs) || 0);
    // Комментарий: splitStatements нужен для SQL-скриптов с несколькими запросами.
    const statements = splitStatements
      ? resolvedSql
          .split(';')
          .map(statement => statement.trim())
          .filter(Boolean)
      : [resolvedSql];
    let lastResponse = null;

    for (let attempt = 1; attempt <= normalizedAttempts; attempt += 1) {
      const statementResponses = [];
      let finalResponse = null;

      for (const statement of statements) {
        const { rows, fields } = await executeDbQuery({ sql: statement, params, db, useSsh });
        const rowsArray = Array.isArray(rows) ? rows : [];
        const limitValue = Number(limit);
        const limitedRows =
          Number.isFinite(limitValue) && limitValue > 0
            ? rowsArray.slice(0, limitValue)
            : rowsArray;

        const response = {
          Sql: statement,
          Rows: limitedRows,
          RowsCount: limitedRows.length,
        };

        if (isBalanceUpdateStatement(statement)) {
          // Комментарий: фиксируем адреса с подменённым балансом для пост-обработки при падении сценария.
          const paramIndex = getAddressIdParamIndex(statement);
          const paramList = Array.isArray(params) ? params : [];
          const addressId = paramIndex !== null ? paramList[paramIndex] : null;
          await recordBalanceOverrideAddress(addressId, { db, useSsh });
        }

        if (!Array.isArray(rows)) {
          response.Result = rows;
        }

        if (debug) {
          response.Params = params;
          if (Array.isArray(fields)) {
            response.Columns = fields.map(field => field?.name).filter(Boolean);
          }
        }

        let matchedItem = null;
        if (match && typeof match === 'object') {
          matchedItem = limitedRows.find(row => matchesCriteria(row, match)) || null;
          response.Matched = Boolean(matchedItem);
          response.MatchedItem = matchedItem;
        }

        if (single) {
          response.Single = limitedRows[0] ?? null;
          if (!match) {
            response.Matched = Boolean(limitedRows[0]);
            response.MatchedItem = limitedRows[0] ?? null;
          }
        }

        statementResponses.push(response);
        finalResponse = response;
      }

      if (!finalResponse) {
        finalResponse = { Sql: resolvedSql, Rows: [], RowsCount: 0 };
      }

      if (splitStatements) {
        finalResponse = {
          ...finalResponse,
          Sql: resolvedSql,
          StatementsCount: statementResponses.length,
          Statements: statementResponses,
        };
      }

      lastResponse = finalResponse;

      // Retry only when a match/single is expected but not found.
      const shouldRetry =
        attempt < normalizedAttempts &&
        ((match && !finalResponse.Matched) || (single && !finalResponse.Single));
      if (!shouldRetry) return finalResponse;
      if (attemptDelay > 0) {
        await new Promise(resolve => setTimeout(resolve, attemptDelay));
      }
    }

    return lastResponse ?? { Sql: resolvedSql, Rows: [], RowsCount: 0 };
  }

  async _dbQueryMonitor(options = {}) {
    const {
      sql,
      params = [],
      match = null,
      limit = null,
      single = false,
      useSsh,
      db = null,
      debug = false,
      monitor = {},
    } = options || {};

    const {
      statusSql,
      statusParams = [],
      proxyIdField = 'ProxyWithdrawalId',
      statusOneValue = 1,
      statusFiveValue = 5,
      pendingStatuses = null,
      stage1PollMs = 20000,
      stage1IdleTimeoutMs = 120000,
      stage2PollMs = 10000,
      stage2IdleTimeoutMs = 120000,
      allowedStatuses = [1, 2, 3, 5],
      stage1TimeoutMessage = 'Статусы 1/5 не меняются более 2 минут.',
      stage2TimeoutMessage = 'Статусы 5 не изменяются более 2 минут.',
      unexpectedStatusMessage = 'Обнаружены транзакции с неподдерживаемыми статусами.',
      missingProxyIdMessage = 'Не удалось определить ProxyWithdrawalId для мониторинга.',
    } = monitor || {};

    if (!statusSql || typeof statusSql !== 'string') {
      throw new Error('monitor.statusSql is required.');
    }

    const normalizedStage1PollMs = Math.max(0, Number(stage1PollMs) || 0);
    const normalizedStage2PollMs = Math.max(0, Number(stage2PollMs) || 0);
    const normalizedStage1TimeoutMs = Math.max(0, Number(stage1IdleTimeoutMs) || 0);
    const normalizedStage2TimeoutMs = Math.max(0, Number(stage2IdleTimeoutMs) || 0);
    const statusOne = Number(statusOneValue ?? 1);
    const statusFive = Number(statusFiveValue ?? 5);
    // Статусы, которые считаем "в обработке" на второй стадии (очередь/подтверждение).
    const pendingStatusList = Array.isArray(pendingStatuses) ? pendingStatuses : [statusFive];
    const pendingStatusSet = new Set(
      pendingStatusList.map(value => Number(value)).filter(value => Number.isFinite(value))
    );
    pendingStatusSet.delete(statusOne);
    if (!pendingStatusSet.size && Number.isFinite(statusFive)) {
      pendingStatusSet.add(statusFive);
    }
    const allowedStatusSet = new Set(
      (Array.isArray(allowedStatuses) ? allowedStatuses : [allowedStatuses]).map(value =>
        Number(value)
      )
    );

    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

    const runBaseQuery = async () => {
      const { rows, fields } = await executeDbQuery({ sql, params, db, useSsh });
      const rowsArray = Array.isArray(rows) ? rows : [];
      const limitValue = Number(limit);
      const limitedRows =
        Number.isFinite(limitValue) && limitValue > 0 ? rowsArray.slice(0, limitValue) : rowsArray;

      const response = {
        Sql: sql,
        Rows: limitedRows,
        RowsCount: limitedRows.length,
      };

      if (!Array.isArray(rows)) {
        response.Result = rows;
      }

      if (debug) {
        response.Params = params;
        if (Array.isArray(fields)) {
          response.Columns = fields.map(field => field?.name).filter(Boolean);
        }
      }

      let matchedItem = null;
      if (match && typeof match === 'object') {
        matchedItem = limitedRows.find(row => matchesCriteria(row, match)) || null;
        response.Matched = Boolean(matchedItem);
        response.MatchedItem = matchedItem;
      }

      if (single) {
        response.Single = limitedRows[0] ?? null;
        if (!match) {
          response.Matched = Boolean(limitedRows[0]);
          response.MatchedItem = limitedRows[0] ?? null;
        }
      }

      return response;
    };

    const buildSnapshot = rows => {
      const snapshot = new Map();
      for (const row of rows) {
        const id = row?.Id ?? row?.TransactionId ?? row?.TxId;
        if (id === undefined || id === null || id === '') continue;
        const statusValue = Number(row?.Status ?? row?.status);
        snapshot.set(String(id), Number.isFinite(statusValue) ? statusValue : null);
      }
      return snapshot;
    };

    const snapshotChanged = (prev, next) => {
      if (!prev) return true;
      if (prev.size !== next.size) return true;
      for (const [key, value] of next.entries()) {
        if (!prev.has(key) || prev.get(key) !== value) return true;
      }
      return false;
    };

    const collectStatusMetrics = rows => {
      let total = 0;
      let status1 = 0;
      let pending = 0;
      let status2 = 0;
      let status3 = 0;
      let missingChain = 0;
      let unexpected = 0;

      for (const row of rows) {
        if (!row) continue;
        total += 1;
        const statusValue = Number(row.Status ?? row.status);
        if (!allowedStatusSet.has(statusValue)) unexpected += 1;
        if (statusValue === statusOne) status1 += 1;
        if (pendingStatusSet.has(statusValue)) pending += 1;
        if (statusValue === 2) {
          status2 += 1;
          const block = row.BlockNumber ?? row.blocknumber;
          const nodeTime = row.NodeTime ?? row.nodetime;
          const missingBlock = block === null || block === undefined || block === '';
          const missingNodeTime = nodeTime === null || nodeTime === undefined || nodeTime === '';
          if (missingBlock || missingNodeTime) missingChain += 1;
        }
        if (statusValue === 3) status3 += 1;
      }

      return {
        TotalCount: total,
        Status1Count: status1,
        PendingCount: pending,
        SuccessCount: status2,
        FailedCount: status3,
        MissingChainCount: missingChain,
        UnexpectedStatusCount: unexpected,
      };
    };

    let lastSnapshot = null;
    let lastChangeAt = Date.now();
    let stage2StartedAt = null;

    while (true) {
      const baseResponse = await runBaseQuery();
      const baseRow =
        baseResponse.Single ?? baseResponse.MatchedItem ?? baseResponse.Rows?.[0] ?? null;

      if (!baseRow) {
        return baseResponse;
      }

      const proxyId =
        baseRow?.[proxyIdField] ?? baseRow?.ProxyWithdrawalId ?? baseRow?.Id ?? null;
      if (proxyId === null || proxyId === undefined || proxyId === '') {
        throw new Error(missingProxyIdMessage);
      }

      const statusQueryParams = Array.isArray(statusParams) ? statusParams.slice() : [];
      statusQueryParams.unshift(proxyId);
      const { rows: statusRows } = await executeDbQuery({
        sql: statusSql,
        params: statusQueryParams,
        db,
        useSsh,
      });
      const statusList = Array.isArray(statusRows) ? statusRows : [];

      const snapshot = buildSnapshot(statusList);
      if (snapshotChanged(lastSnapshot, snapshot)) {
        lastChangeAt = Date.now();
      }
      lastSnapshot = snapshot;

      const metrics = collectStatusMetrics(statusList);
      const summaryRow = { ...baseRow, ...metrics };

      // Обновляем итоговую строку, чтобы в артефактах были актуальные статусы.
      baseResponse.Rows = [summaryRow];
      baseResponse.RowsCount = baseResponse.Rows.length;
      if (single) baseResponse.Single = summaryRow;

      if (match && typeof match === 'object') {
        baseResponse.MatchedItem = matchesCriteria(summaryRow, match) ? summaryRow : null;
        baseResponse.Matched = Boolean(baseResponse.MatchedItem);
      } else {
        baseResponse.MatchedItem = summaryRow;
        baseResponse.Matched = Boolean(summaryRow);
      }

      if (metrics.TotalCount <= 0) {
        return baseResponse;
      }

      if (metrics.UnexpectedStatusCount > 0) {
        throw new Error(unexpectedStatusMessage);
      }

      const hasStatus1 = metrics.Status1Count > 0;
      const hasPending = metrics.PendingCount > 0;
      const hasMissingChain = metrics.MissingChainCount > 0;

      if (hasStatus1) {
        stage2StartedAt = null;
        if (normalizedStage1TimeoutMs > 0 && Date.now() - lastChangeAt >= normalizedStage1TimeoutMs) {
          throw new Error(stage1TimeoutMessage);
        }
        if (normalizedStage1PollMs > 0) {
          await sleep(normalizedStage1PollMs);
          continue;
        }
        return baseResponse;
      }

      if (!hasPending && !hasMissingChain) {
        return baseResponse;
      }

      if (!stage2StartedAt) {
        stage2StartedAt = Date.now();
        lastChangeAt = stage2StartedAt;
      }

      if (normalizedStage2TimeoutMs > 0 && Date.now() - lastChangeAt >= normalizedStage2TimeoutMs) {
        throw new Error(stage2TimeoutMessage);
      }

      if (normalizedStage2PollMs > 0) {
        await sleep(normalizedStage2PollMs);
        continue;
      }

      return baseResponse;
    }
  }

  async compare(payload = {}) {
    const {
      left,
      right,
      dbRow,
      apiRow,
      fields = null,
      caseInsensitiveKeys = true,
      normalize = 'string',
      nullAsEmpty = true,
      trimStrings = true,
      includeValues = true,
      includeObjects = false,
    } = payload || {};

    const leftItem = dbRow ?? left ?? null;
    const rightItem = apiRow ?? right ?? null;
    const differences = [];

    if (!leftItem) differences.push({ field: '__left__', reason: 'missing' });
    if (!rightItem) differences.push({ field: '__right__', reason: 'missing' });

    const fieldList =
      Array.isArray(fields) && fields.length
        ? fields
        : leftItem && typeof leftItem === 'object'
        ? Object.keys(leftItem)
        : [];

    const leftMap = caseInsensitiveKeys ? buildKeyMap(leftItem) : {};
    const rightMap = caseInsensitiveKeys ? buildKeyMap(rightItem) : {};

    for (const field of fieldList) {
      const leftValue = getFieldValue(leftItem, field, leftMap, caseInsensitiveKeys);
      const rightValue = getFieldValue(rightItem, field, rightMap, caseInsensitiveKeys);
      const leftNorm = normalizeComparable(leftValue, {
        mode: normalize,
        nullAsEmpty,
        trimStrings,
      });
      const rightNorm = normalizeComparable(rightValue, {
        mode: normalize,
        nullAsEmpty,
        trimStrings,
      });

      if (leftNorm !== rightNorm) {
        const diff = { field, left: leftNorm, right: rightNorm };
        if (includeValues) {
          diff.leftRaw = leftValue;
          diff.rightRaw = rightValue;
        }
        differences.push(diff);
      }
    }

    const response = {
      Matched: differences.length === 0,
      Differences: differences,
      Fields: fieldList,
    };

    if (includeObjects) {
      response.Left = leftItem;
      response.Right = rightItem;
    }

    return response;
  }

  async echo(payload = {}) {
    // Комментарий: в echo-ответах оставляем только пользовательские поля без внутреннего service-meta runner-а.
    const clonedPayload = deepClone(payload);
    return stripInternalScenarioFields(clonedPayload);
  }

  async readJsonLinesFile(payload = {}) {
    const { path: filePath } = payload || {};
    if (!filePath) throw new Error('path is required.');

    const resolvedPath = path.isAbsolute(filePath)
      ? filePath
      : path.resolve(process.cwd(), filePath);
    if (!fs.existsSync(resolvedPath)) {
      return { Exists: false, Items: [], Count: 0, Path: resolvedPath, SkippedLines: 0 };
    }

    const raw = fs.readFileSync(resolvedPath, 'utf8');
    const lines = raw.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const items = [];
    let skipped = 0;

    for (const line of lines) {
      try {
        items.push(JSON.parse(line));
      } catch {
        // Комментарий: пропускаем битые строки, чтобы не ронять сценарий.
        skipped += 1;
      }
    }

    return {
      Exists: true,
      Items: items,
      Count: items.length,
      Path: resolvedPath,
      SkippedLines: skipped,
    };
  }

  async renameFile(payload = {}) {
    const { path: filePath, prefix = '', target = null, overwrite = false } = payload || {};
    if (!filePath) throw new Error('path is required.');

    const fromPath = path.isAbsolute(filePath)
      ? filePath
      : path.resolve(process.cwd(), filePath);
    if (!fs.existsSync(fromPath)) {
      return { Renamed: false, Exists: false, From: fromPath, To: null };
    }

    const targetPath = target
      ? (path.isAbsolute(target) ? target : path.resolve(process.cwd(), target))
      : path.join(path.dirname(fromPath), `${prefix}${path.basename(fromPath)}`);

    if (fs.existsSync(targetPath)) {
      if (!overwrite) {
        return { Renamed: false, Exists: true, From: fromPath, To: targetPath, Reason: 'target_exists' };
      }
      fs.rmSync(targetPath, { force: true });
    }

    // Комментарий: переименование нужно для фиксации успешной пост-обработки.
    fs.renameSync(fromPath, targetPath);
    return { Renamed: true, Exists: true, From: fromPath, To: targetPath };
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
