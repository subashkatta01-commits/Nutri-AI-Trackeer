import assert from 'node:assert/strict';
import test from 'node:test';
import { toPostgresSql } from './postgresSql.js';

test('translates SQLite date, case-insensitive, and placeholder syntax for Postgres', () => {
  const sql = `
    SELECT DATE('now', 'localtime', '-30 days') AS start_date,
      DATE('now', 'localtime') AS current_date,
      DATE(created_at, 'localtime') AS log_date,
      CAST(strftime('%H', created_at, 'localtime') AS INTEGER) AS log_hour,
      CAST(strftime('%M', created_at, 'localtime') AS INTEGER) AS log_minute
    FROM meal_logs
    WHERE username = ? COLLATE NOCASE AND meal_name LIKE ?
  `;

  assert.equal(toPostgresSql(sql, 'Asia/Kolkata'), `
    SELECT ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date - 30) AS start_date,
      ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date) AS current_date,
      ((created_at AT TIME ZONE 'Asia/Kolkata')::date) AS log_date,
      CAST(EXTRACT(HOUR FROM created_at AT TIME ZONE 'Asia/Kolkata') AS INTEGER) AS log_hour,
      CAST(EXTRACT(MINUTE FROM created_at AT TIME ZONE 'Asia/Kolkata') AS INTEGER) AS log_minute
    FROM meal_logs
    WHERE LOWER(username) = LOWER($1) AND meal_name ILIKE $2
  `);
});

test('escapes a time zone before embedding it in the SQL expression', () => {
  assert.equal(
    toPostgresSql("SELECT DATE(created_at, 'localtime')", "UTC' --"),
    "SELECT ((created_at AT TIME ZONE 'UTC'' --')::date)"
  );
});

test('keeps insights log dates as text for consistent database results', () => {
  assert.equal(
    toPostgresSql("SELECT CAST(DATE(created_at, 'localtime') AS TEXT) AS log_date", 'Asia/Kolkata'),
    "SELECT CAST(((created_at AT TIME ZONE 'Asia/Kolkata')::date) AS TEXT) AS log_date"
  );
});
