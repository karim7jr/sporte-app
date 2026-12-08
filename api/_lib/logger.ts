export type LogSeverity = 'INFO' | 'WARNING' | 'ERROR';

const SENSITIVE_KEY_PATTERN =
  /^(authorization|cookie|set-cookie|apikey|api_key|secret|token|password|passwd|keypass|storepass|billingemail|contactemail|email|promocode|code)$/i;

export function isProductionRuntime(): boolean {
  const nodeEnv = (process.env.NODE_ENV ?? '').trim().toLowerCase();
  if (nodeEnv === 'production') return true;
  if (nodeEnv === 'development' || nodeEnv === 'test') return false;
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV === 'production' ||
      process.env.K_SERVICE ||
      process.env.K_REVISION
  );
}

export function sanitizeLogValue(value: unknown, depth = 0): unknown {
  if (depth > 3) return '[Truncated]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value
      .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
      .replace(/\b(AIza[0-9A-Za-z_-]{20,}|sk_(live|test)_[0-9A-Za-z]+|ghp_[0-9A-Za-z]+)\b/g, '[REDACTED]')
      .replace(/[\r\n]+/g, ' ')
      .slice(0, 400);
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 10).map((item) => sanitizeLogValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeLogValue(v, depth + 1);
      }
    }
    return out;
  }
  return String(value).slice(0, 200);
}

export function writeStructuredLog(
  severity: LogSeverity,
  event: string,
  meta: Record<string, unknown> = {}
): void {
  const entry = {
    severity,
    timestamp: new Date().toISOString(),
    event,
    env: isProductionRuntime() ? 'production' : 'development',
    ...(sanitizeLogValue(meta) as Record<string, unknown>),
  };
  const line = JSON.stringify(entry);
  if (severity === 'ERROR') {
    console.error(line);
  } else if (severity === 'WARNING') {
    console.warn(line);
  } else if (!isProductionRuntime() || process.env.VERBOSE_ACCESS_LOGS === 'true') {
    console.log(line);
  }
}

export function logInfo(event: string, meta?: Record<string, unknown>): void {
  writeStructuredLog('INFO', event, meta);
}

export function logWarn(event: string, meta?: Record<string, unknown>): void {
  writeStructuredLog('WARNING', event, meta);
}

export function logError(
  event: string,
  err?: unknown,
  meta: Record<string, unknown> = {}
): void {
  const errorDetail =
    err instanceof Error
      ? {
          errorName: err.name,
          errorMessage: sanitizeLogValue(err.message),
          ...(isProductionRuntime()
            ? {}
            : { stackPreview: sanitizeLogValue(err.stack?.split('\n').slice(0, 4).join(' | ')) }),
        }
      : err !== undefined
      ? { errorMessage: sanitizeLogValue(String(err)) }
      : {};

  writeStructuredLog('ERROR', event, {
    ...meta,
    ...errorDetail,
  });
}
