import Database from 'better-sqlite3';
import dotenv from 'dotenv';
import { existsSync, readFileSync } from 'node:fs';
import { createPostgresPool } from '../backend/postgresPool.js';

dotenv.config();

const databaseUrl = process.env.DATABASE_URL?.trim();
const sqlitePath = 'diet_tracker.sqlite';
const tables = [
  'users',
  'pending_signups',
  'nutrition_goals',
  'user_profiles',
  'meal_logs',
  'weight_logs',
  'water_logs',
  'exercise_logs',
  'sleep_logs',
  'progress_photos',
  'password_reset_tokens'
];
const identityTables = tables.filter((table) => table !== 'pending_signups');

if (!databaseUrl) {
  throw new Error('Set DATABASE_URL to your Supabase Postgres connection string before migrating.');
}
if (!existsSync(sqlitePath)) {
  throw new Error(`Could not find ${sqlitePath} in the project directory.`);
}

const sqlite = new Database(sqlitePath, { readonly: true, fileMustExist: true });
const pool = createPostgresPool(databaseUrl, { max: 1 });

try {
  const schema = readFileSync(new URL('../backend/supabase-schema.sql', import.meta.url), 'utf8');
  for (const statement of schema.split(';').map((part) => part.trim()).filter(Boolean)) {
    await pool.query(statement);
  }

  const client = await pool.connect();
  try {
    for (const table of tables) {
      const sourceTable = sqlite.prepare(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?"
      ).get(table);
      if (!sourceTable) {
        throw new Error(`SQLite table "${table}" is missing. Open the app once with SQLite before migrating.`);
      }

      const { rows } = await client.query(`SELECT COUNT(*)::integer AS count FROM ${table}`);
      if (rows[0].count > 0) {
        throw new Error(`Supabase table "${table}" is not empty. Migration stopped to avoid merging or overwriting data.`);
      }
    }

    await client.query('BEGIN');
    for (const table of tables) {
      const columns = sqlite.prepare(`PRAGMA table_info(${table})`).all().map(({ name }) => name);
      const rows = sqlite.prepare(`SELECT * FROM ${table}`).all();
      const batchSize = 100;

      for (let offset = 0; offset < rows.length; offset += batchSize) {
        const batch = rows.slice(offset, offset + batchSize);
        const values = [];
        const tuples = batch.map((row) => {
          const placeholders = columns.map((column) => {
            values.push(row[column]);
            return `$${values.length}`;
          });
          return `(${placeholders.join(', ')})`;
        });
        await client.query(
          `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${tuples.join(', ')}`,
          values
        );
      }
      console.info(`Migrated ${rows.length} row(s) from ${table}.`);
    }

    for (const table of identityTables) {
      await client.query(
        `SELECT setval(pg_get_serial_sequence($1, 'id'), COALESCE(MAX(id), 1), COUNT(*) > 0) FROM ${table}`,
        [table]
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
} finally {
  sqlite.close();
  await pool.end();
}

console.info('SQLite data migration to Supabase completed.');
