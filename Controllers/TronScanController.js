import { createHttpClient } from '../tests/common/httpClient.js';

function normalizeNetwork(value) {
  const raw = String(value || 'mainnet').trim().toLowerCase();
  return raw || 'mainnet';
}

function resolveBaseUrl(network, overrideUrl) {
  if (overrideUrl) return String(overrideUrl);
  if (network.includes('test') || network.includes('nile')) {
    return 'https://nile.tronscan.org';
  }
  return 'https://tronscan.org';
}

function resolveTronGridUrl(network, overrideUrl) {
  if (overrideUrl) return String(overrideUrl);
  if (network.includes('test') || network.includes('nile')) {
    return 'https://nile.trongrid.io';
  }
  return 'https://api.trongrid.io';
}

export class TronScanController {
  static CONTROLLER_NAME = 'TronScan';

  async checkTransaction(payload = {}) {
    const txId = String(payload.TxId || payload.txId || '').trim();
    const network = normalizeNetwork(payload.Network || payload.network);
    const timeoutMs = Number(payload.TimeoutMs ?? payload.timeoutMs ?? 15000);
    const baseUrl = resolveBaseUrl(network, payload.BaseUrl || payload.baseUrl);
    const tronGridUrl = resolveTronGridUrl(
      network,
      payload.TronGridUrl || payload.tronGridUrl || payload.BaseGridUrl || payload.baseGridUrl
    );

    if (!txId) {
      return {
        Matched: false,
        Found: false,
        Error: 'TxId is required',
        Network: network,
        Url: baseUrl,
      };
    }

    const timeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 15000;
    let tronGridError = null;
    let tronGridStatus = null;

    // 1) Основная проверка через TronGrid: достоверный факт наличия TxId.
    try {
      const gridClient = createHttpClient({ baseURL: tronGridUrl });
      const gridResponse = await gridClient.post(
        '/wallet/gettransactionbyid',
        { value: txId },
        { timeout }
      );
      tronGridStatus = gridResponse?.status;
      const data = gridResponse?.data;
      const gridTxId =
        data && typeof data === 'object' ? data.txID || data.txId || data.TxID : null;

      if (gridTxId && String(gridTxId).toLowerCase() === txId.toLowerCase()) {
        return {
          Matched: true,
          Found: true,
          StatusCode: tronGridStatus,
          Network: network,
          Url: `${tronGridUrl}/wallet/gettransactionbyid`,
          TxId: txId,
          Source: 'TronGrid',
        };
      }
    } catch (error) {
      tronGridError = error?.message || String(error);
    }

    // 2) Фоллбек: проверка через публичную страницу Tronscan.
    const client = createHttpClient({ baseURL: baseUrl });
    const path = `/#/transaction/${txId}`;
    let response = null;

    try {
      response = await client.get(path, { timeout });
    } catch (error) {
      return {
        Matched: false,
        Found: false,
        Error: error?.message || String(error),
        Network: network,
        Url: `${baseUrl}${path}`,
        TronGridError: tronGridError,
      };
    }

    const status = response?.status;
    const rawBody =
      typeof response?.data === 'string' ? response.data : JSON.stringify(response?.data ?? '');
    const bodyLower = rawBody.toLowerCase();
    const txLower = txId.toLowerCase();
    const notFoundHint = bodyLower.includes('not found') || bodyLower.includes('notfound');
    const found = status >= 200 && status < 300 && bodyLower.includes(txLower) && !notFoundHint;

    return {
      Matched: found,
      Found: found,
      StatusCode: status,
      Network: network,
      Url: `${baseUrl}${path}`,
      TxId: txId,
      NotFoundHint: notFoundHint,
      TronGridStatusCode: tronGridStatus,
      TronGridError: tronGridError,
      Source: 'TronScan',
    };
  }
}

export default new TronScanController();
