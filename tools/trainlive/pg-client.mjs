// Shared TLS-safe PostgreSQL client helper for trusted operator scripts.
// Mirrors apps/trainlive/src/lib/db-config.ts so non-loopback hosts (e.g. Neon)
// enforce TLS verify-full by default while local/CI loopback uses disable.
// Never logs credentials or connection strings.
import fs from 'node:fs';

const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const SSL_PARAMS = ['sslmode', 'ssl', 'sslcert', 'sslkey', 'sslrootcert', 'sslnegotiation', 'uselibpqcompat'];

export function buildPgClientConfig(envName, applicationName = 'trainlive-operator', env = process.env) {
  const raw = env[envName];
  if (!raw) throw new Error(`${envName} is required`);
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${envName} is not a valid URL`);
  }
  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
    throw new Error(`${envName} must use the postgresql:// scheme`);
  }
  for (const p of SSL_PARAMS) url.searchParams.delete(p);

  const explicit = env.TRAINLIVE_DB_SSL;
  if (explicit && !['verify-full', 'require', 'disable'].includes(explicit)) {
    throw new Error('TRAINLIVE_DB_SSL must be verify-full, require or disable');
  }
  const mode = explicit || (LOOPBACK.has(url.hostname.toLowerCase()) ? 'disable' : 'verify-full');
  const ca = env.TRAINLIVE_DB_CA_CERT?.trim().replace(/\\n/g, '\n') ||
    (env.TRAINLIVE_DB_CA_CERT_FILE ? fs.readFileSync(env.TRAINLIVE_DB_CA_CERT_FILE, 'utf8') : undefined);
  const ssl = mode === 'disable'
    ? false
    : mode === 'require'
      ? { rejectUnauthorized: false }
      : { rejectUnauthorized: true, ca };

  return {
    cfg: {
      connectionString: url.toString(),
      ssl,
      connectionTimeoutMillis: 10000,
      application_name: applicationName,
    },
    mode,
    host: url.hostname,
  };
}

export async function createPgClient(envName = 'DATABASE_URL_ADMIN', applicationName = 'trainlive-operator', env = process.env) {
  const { cfg } = buildPgClientConfig(envName, applicationName, env);
  const { default: pg } = await import('pg');
  return new pg.Client(cfg);
}
