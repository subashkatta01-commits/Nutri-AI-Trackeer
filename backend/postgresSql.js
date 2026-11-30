export function toPostgresSql(sql, timeZone) {
  const safeTimeZone = timeZone.replace(/'/g, "''");
  const converted = sql
    .replace(/IFNULL\s*\(/gi, 'COALESCE(')
    .replace(/DATE\('now',\s*'localtime',\s*'-30 days'\)/gi, `((CURRENT_TIMESTAMP AT TIME ZONE '${safeTimeZone}')::date - 30)`)
    .replace(/DATE\('now',\s*'localtime'\)/gi, `((CURRENT_TIMESTAMP AT TIME ZONE '${safeTimeZone}')::date)`)
    .replace(/DATE\(([\w.]+),\s*'localtime'\)/gi, `(($1 AT TIME ZONE '${safeTimeZone}')::date)`)
    .replace(/strftime\('%H',\s*([\w.]+),\s*'localtime'\)/gi, `EXTRACT(HOUR FROM $1 AT TIME ZONE '${safeTimeZone}')`)
    .replace(/strftime\('%M',\s*([\w.]+),\s*'localtime'\)/gi, `EXTRACT(MINUTE FROM $1 AT TIME ZONE '${safeTimeZone}')`)
    .replace(/\bLIKE\b/gi, 'ILIKE')
    .replace(/(\b[\w.]+)\s*=\s*\?\s+COLLATE NOCASE/gi, 'LOWER($1) = LOWER(?)')
    .replace(/\b[Aa][Ss]\s+([a-z][A-Za-z0-9_]*[A-Z][A-Za-z0-9_]*)\b/g, 'AS "$1"');
  let parameterIndex = 0;
  return converted.replace(/\?/g, () => `$${++parameterIndex}`);
}
