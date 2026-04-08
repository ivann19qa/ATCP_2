import fs from 'fs';
import mysql from 'mysql2/promise';
import { Client as SshClient } from 'ssh2';
import { loadEnv, resolveFromRepo } from '../common/env.js';

const DEFAULT_DB_PORT = 3306;
const DEFAULT_SSH_PORT = 22;
const DEFAULT_CONNECT_TIMEOUT_MS = 20000;

function toInt(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function hasValue(value) {
  return value !== undefined && value !== null && String(value).trim() !== '';
}

function normalizeAuthMethod(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  if (!raw) return 'auto';
  if (['agent', 'ssh-agent', 'ssh_agent'].includes(raw)) return 'agent';
  if (['publickey', 'public-key', 'public_key', 'key'].includes(raw)) return 'publickey';
  if (['password', 'pass', 'pwd'].includes(raw)) return 'password';
  if (['auto', 'default'].includes(raw)) return 'auto';
  return 'auto';
}

function getEnvPath() {
  const override = process.env.AUTO_DB_ENV_FILE;
  if (override && fs.existsSync(override)) return override;
  return resolveFromRepo('env.db.txt');
}

function normalizeDbConfig(env, overrides = {}) {
  const sshOverrides = overrides?.ssh || {};
  const methodAuth = normalizeAuthMethod(
    sshOverrides.methodAuth || sshOverrides.methodauth || sshOverrides.authMethod || env.DB_SSH_methodauth
  );
  return {
    host: overrides.host || env.DB_server || env.DB_host || '127.0.0.1',
    port: toInt(overrides.port || env.DB_port, DEFAULT_DB_PORT),
    database: overrides.database || env.DB_name,
    user: overrides.user || env.DB_user,
    password: overrides.password || env.DB_user_pasword,
    connectTimeoutMs: toInt(
      overrides.connectTimeoutMs || env.DB_connect_timeout_ms,
      DEFAULT_CONNECT_TIMEOUT_MS
    ),
    ssh: {
      methodAuth,
      host: sshOverrides.host || env.DB_SSH_host || null,
      port: toInt(sshOverrides.port || env.DB_SSH_port, DEFAULT_SSH_PORT),
      username: sshOverrides.username || env.DB_SSH_user || null,
      privateKeyPath: sshOverrides.privateKeyPath || env.DB_SSH_user_SecretKey || null,
      passphrase: sshOverrides.passphrase || env.DB_SSH_passphrase || null,
      password: sshOverrides.password || env.DB_SSH_password || null,
      agent:
        sshOverrides.agent || env.DB_SSH_agent || process.env.SSH_AUTH_SOCK || null,
      readyTimeoutMs: toInt(
        sshOverrides.readyTimeoutMs || env.DB_SSH_ready_timeout_ms,
        DEFAULT_CONNECT_TIMEOUT_MS
      ),
      keepaliveIntervalMs: toInt(
        sshOverrides.keepaliveIntervalMs || env.DB_SSH_keepalive_ms,
        10000
      ),
    },
  };
}

function validateDbConfig(dbConfig, useSsh) {
  const missing = [];
  if (!hasValue(dbConfig.database)) missing.push('DB_name');
  if (!hasValue(dbConfig.user)) missing.push('DB_user');
  if (!hasValue(dbConfig.password)) missing.push('DB_user_pasword');
  if (!hasValue(dbConfig.host)) missing.push('DB_server');
  if (!Number.isFinite(dbConfig.port)) missing.push('DB_port');
  if (missing.length) {
    throw new Error(`Missing DB config values: ${missing.join(', ')}`);
  }

  if (useSsh) {
    const sshMissing = [];
    if (!hasValue(dbConfig.ssh.host)) sshMissing.push('DB_SSH_host');
    if (!hasValue(dbConfig.ssh.username)) sshMissing.push('DB_SSH_user');
    const hasKey = hasValue(dbConfig.ssh.privateKeyPath);
    const hasPassword = hasValue(dbConfig.ssh.password);
    const hasAgent = hasValue(dbConfig.ssh.agent);
    const methodAuth = normalizeAuthMethod(dbConfig.ssh.methodAuth);

    if (methodAuth === 'agent') {
      if (!hasAgent) sshMissing.push('DB_SSH_agent or SSH_AUTH_SOCK');
    } else if (methodAuth === 'password') {
      if (!hasPassword) sshMissing.push('DB_SSH_password');
    } else if (methodAuth === 'publickey') {
      if (!hasKey) sshMissing.push('DB_SSH_user_SecretKey');
    } else if (!hasKey && !hasPassword && !hasAgent) {
      sshMissing.push('DB_SSH_user_SecretKey or DB_SSH_password or DB_SSH_agent');
    }
    if (sshMissing.length) {
      throw new Error(`Missing SSH config values: ${sshMissing.join(', ')}`);
    }
  }
}

function readPrivateKey(privateKeyPath) {
  if (!privateKeyPath) return null;
  if (!fs.existsSync(privateKeyPath)) {
    throw new Error(`SSH private key not found: ${privateKeyPath}`);
  }
  const raw = fs.readFileSync(privateKeyPath, 'utf8');
  if (raw.includes('PuTTY-User-Key-File')) {
    throw new Error(
      'SSH key is in PuTTY .ppk format. Convert it to OpenSSH/PEM and update DB_SSH_user_SecretKey.'
    );
  }
  return raw;
}

async function openSshTunnel(sshConfig, targetHost, targetPort) {
  return new Promise((resolve, reject) => {
    const ssh = new SshClient();
    let settled = false;

    const onError = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const methodAuth = normalizeAuthMethod(sshConfig.methodAuth);
    const connectOptions = {
      host: sshConfig.host,
      port: sshConfig.port,
      username: sshConfig.username,
      readyTimeout: sshConfig.readyTimeoutMs,
      keepaliveInterval: sshConfig.keepaliveIntervalMs,
    };

    if (methodAuth === 'agent') {
      connectOptions.agent = sshConfig.agent || undefined;
    } else if (methodAuth === 'password') {
      connectOptions.password = sshConfig.password || undefined;
    } else if (methodAuth === 'publickey') {
      connectOptions.privateKey = readPrivateKey(sshConfig.privateKeyPath) || undefined;
      connectOptions.passphrase = sshConfig.passphrase || undefined;
    } else {
      connectOptions.privateKey = readPrivateKey(sshConfig.privateKeyPath) || undefined;
      connectOptions.passphrase = sshConfig.passphrase || undefined;
      connectOptions.password = sshConfig.password || undefined;
      connectOptions.agent = sshConfig.agent || undefined;
    }

    ssh
      .on('ready', () => {
        ssh.forwardOut('127.0.0.1', 0, targetHost, targetPort, (err, stream) => {
          if (err) {
            ssh.end();
            onError(err);
            return;
          }
          settled = true;
          resolve({ ssh, stream });
        });
      })
      .on('error', onError)
      .connect(connectOptions);
  });
}

export async function executeDbQuery({ sql, params = [], db = {}, useSsh } = {}) {
  if (!hasValue(sql)) throw new Error('sql is required.');
  // DB-настройки общие, не зависят от UserType (иначе env.db.txt потребует USER_*).
  const env = loadEnv(getEnvPath(), { useCache: false, userType: 'root' });
  const config = normalizeDbConfig(env, db || {});
  const sshEnabled = useSsh === undefined ? Boolean(config.ssh.host) : Boolean(useSsh);

  validateDbConfig(config, sshEnabled);

  let ssh = null;
  let stream = null;
  if (sshEnabled) {
    const tunnel = await openSshTunnel(config.ssh, config.host, config.port);
    ssh = tunnel.ssh;
    stream = tunnel.stream;
  }

  const isNamedParams = params && !Array.isArray(params) && typeof params === 'object';
  const connectionConfig = {
    user: config.user,
    password: config.password,
    database: config.database,
    connectTimeout: config.connectTimeoutMs,
    namedPlaceholders: Boolean(isNamedParams),
    charset: 'utf8mb4',
    supportBigNumbers: true,
    bigNumberStrings: true,
    decimalNumbers: true,
  };

  if (stream) {
    connectionConfig.stream = stream;
  } else {
    connectionConfig.host = config.host;
    connectionConfig.port = config.port;
  }

  const connection = await mysql.createConnection(connectionConfig);

  try {
    // Фиксируем autocommit для сессии, чтобы записи UPDATE/INSERT не откатывались при закрытии соединения.
    await connection.query('SET autocommit=1');
    const [rows, fields] = await connection.execute(sql, params);
    return { rows, fields };
  } finally {
    try {
      await connection.end();
    } catch {}
    if (ssh) {
      try {
        ssh.end();
      } catch {}
    }
  }
}
