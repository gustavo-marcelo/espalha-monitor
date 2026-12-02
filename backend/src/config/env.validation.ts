type Env = Record<string, unknown>;

function requireString(env: Env, key: string): string {
  const value = env[key];

  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`Variável de ambiente obrigatória ausente: ${key}`);
  }

  return value;
}

function optionalNumber(env: Env, key: string, fallback: number): number {
  const value = env[key];

  if (value === undefined || value === '') {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Variável de ambiente inválida: ${key}`);
  }

  return parsed;
}

export function validateEnv(env: Env): Env {
  requireString(env, 'DATABASE_URL');

  const jwtSecret = requireString(env, 'JWT_SECRET');

  if (jwtSecret.length < 16) {
    throw new Error('JWT_SECRET deve ter pelo menos 16 caracteres');
  }

  return {
    ...env,
    PORT: optionalNumber(env, 'PORT', 3000),
    JWT_EXPIRES_IN: env.JWT_EXPIRES_IN ?? '8h',
    SSH_KEY_DIR: env.SSH_KEY_DIR ?? './secrets/ssh',
    SSH_CONNECT_TIMEOUT_MS: optionalNumber(env, 'SSH_CONNECT_TIMEOUT_MS', 10_000),
    SSH_COMMAND_TIMEOUT_MS: optionalNumber(env, 'SSH_COMMAND_TIMEOUT_MS', 60_000),
    WORKER_CONCURRENCY: optionalNumber(env, 'WORKER_CONCURRENCY', 5),
    RETENTION_DAYS: optionalNumber(env, 'RETENTION_DAYS', 30),
    DISK_ALERT_PERCENT: optionalNumber(env, 'DISK_ALERT_PERCENT', 90),
  };
}
