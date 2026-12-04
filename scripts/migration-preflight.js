// Explicit opt-in only. No DDL, DML, temporary tables, or automatic migration.
import dotenv from 'dotenv';
import { createDatabasePool } from '../src/config/database.js';
import { normalizeText, isValidItem } from '../src/domain/item.js';

if (process.argv[2] !== '--read-only') {
  console.error('Usage: node scripts/migration-preflight.js --read-only (requires approved DB access)');
  process.exitCode = 1;
} else {
  dotenv.config({ quiet: true });
  const pool = createDatabasePool();
  try {
    const [version] = await pool.query('SELECT VERSION() AS version');
    const [schema] = await pool.query('SHOW CREATE TABLE items');
    const [indexes] = await pool.query('SHOW INDEX FROM items');
    const [rows] = await pool.query('SELECT id, name, category, quantity, item_condition FROM items ORDER BY id');
    const normalized = rows.map(row => ({ ...row, name: normalizeText(row.name), category: normalizeText(row.category) }));
    const invalidIds = normalized.filter(row => !isValidItem(row)).map(row => row.id);
    const normalizationIds = rows.filter((row, i) => row.name !== normalized[i].name || row.category !== normalized[i].category).map(row => row.id);
    // Let MySQL compare the proposed canonical values using the target collation.
    // JavaScript lowercasing is not a substitute for MySQL collation semantics.
    const [duplicates] = await pool.execute(`
      SELECT GROUP_CONCAT(id ORDER BY id) AS conflicting_ids, COUNT(*) AS record_count
      FROM JSON_TABLE(?, '$[*]' COLUMNS (
        id INT PATH '$.id',
        name TEXT PATH '$.name',
        category TEXT PATH '$.category',
        item_condition TEXT PATH '$.item_condition'
      )) AS proposed
      GROUP BY
        CONVERT(name USING utf8mb4) COLLATE utf8mb4_0900_as_ci,
        CONVERT(category USING utf8mb4) COLLATE utf8mb4_0900_as_ci,
        CONVERT(item_condition USING utf8mb4) COLLATE utf8mb4_0900_bin
      HAVING COUNT(*) > 1
    `, [JSON.stringify(normalized)]);
    console.log(JSON.stringify({ version, schema, indexes, invalidIds, normalizationIds, duplicates }, null, 2));
    if (invalidIds.length || duplicates.length) process.exitCode = 1;
  } catch {
    console.error('Preflight failed. Verify server version, schema, permissions and TLS privately. No migration performed.');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
