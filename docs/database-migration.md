# Inventory identity schema and migration

Fresh installs use `db/schema.sql` on MySQL >= 8.0.16. It does not migrate an
existing table. All database execution requires approval and verified access.
No script runs automatically on application startup.

Names/categories use `utf8mb4_0900_as_ci`: case-insensitive, accent-sensitive.
`Projector` and `projector` conflict, but `Cafe` and `Café` differ. MySQL Unicode
collation determines comparison and ordering, rather than JavaScript lowercasing.
Condition uses `utf8mb4_0900_bin` and the existing exact enum CHECK.
The unique key is `(name, category, item_condition)`, named `uq_items_identity`.
Different categories or conditions are valid. Quantity zero is valid.

The API stores names/categories after JavaScript `trim().replace(/\s+/gu, ' ')`.
Whitespace includes tabs, newlines and nonbreaking spaces. Display case is kept.
Lengths are Unicode code points after normalization. Administrative SQL writers
must use the same normalization: the unique index compares stored values and
does not collapse whitespace for arbitrary direct SQL writes.

## Existing database procedure (not executed during development)

1. Obtain explicit approval, identify the intended database privately, stop all
   writers, and take a restorable backup if data matters. Never use café data.
2. Inspect `SELECT VERSION()`, `SHOW CREATE TABLE items`, `SHOW INDEX FROM items`
   and column collations. Confirm enforced CHECK constraints and compatible
   signed INT / timestamp definitions. The migration targets the original
   schema only. If it differs or the identity index already exists, stop and
   review rather than rerunning ALTER blindly.
3. After approved access/configuration, run:

   ```bash
   node scripts/migration-preflight.js --read-only
   ```

   It performs SELECT/SHOW only. It shares API normalization and asks MySQL to
   compare proposed normalized identities under the target collations. Output
   contains schema/index metadata and affected IDs, not credentials or names.
   Keep it private. Unsupported SQL/collation or invalid data is a blocker.
4. If `invalidIds` or `duplicates` is nonempty, stop for a user decision. Never
   automatically delete or merge records. Review `normalizationIds` and the
   exact before/after values privately. Normalize only approved rows using the
   shared `normalizeText` function and parameterized UPDATEs in a transaction,
   preserving `updated_at` when appropriate. Review before committing. This is
   a separate approved administrator action, not provided as an automatic writer.
5. Repeat preflight while writes remain stopped. Require no invalid IDs,
   duplicates or pending normalizations before applying the reviewed file:

   ```sql
   SOURCE db/migrations/001-items-identity.sql
   SHOW WARNINGS;
   SHOW CREATE TABLE items;
   SHOW INDEX FROM items;
   ```

   ALTER TABLE commits implicitly. A failed ALTER must be inspected before
   retrying. Backup restoration or a separately reviewed reverse migration is
   the recovery path, not SQL ROLLBACK for DDL.
6. On an approved isolated test database, verify case/space-normalized duplicate
   POST and PUT return 409, accent differences remain distinct, same-name items
   with different category/condition succeed, unchanged self-update returns 200,
   and simultaneous canonical creates yield one success and one conflict.
   Check constraints and direct duplicate INSERT rejection on real MySQL.
7. Verify filtering/sorting and restart application writers. Record real results
   separately from mock tests. No successful database migration or enforcement
   is claimed until these checks actually run.
