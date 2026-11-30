import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';

const { Pool } = pg;

export function createPostgresPool(connectionString, { max = 10 } = {}) {
  const certificatePath = process.env.DATABASE_SSL_CA_PATH?.trim();
  const ssl = {
    rejectUnauthorized: true,
    ...(certificatePath ? { ca: readFileSync(resolve(certificatePath), 'utf8') } : {})
  };

  return new Pool({
    connectionString,
    ssl,
    max
  });
}
