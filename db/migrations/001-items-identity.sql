-- MANUAL ONLY: complete docs/database-migration.md, backup and approval first.
-- Stop application writes and normalize reviewed rows before this statement.
-- MySQL DDL commits implicitly. Do not assume a transaction can undo this.
USE inventory_db;
ALTER TABLE items
    MODIFY name VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci NOT NULL,
    MODIFY category VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci NOT NULL,
    MODIFY item_condition VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
    ADD UNIQUE KEY uq_items_identity (name, category, item_condition);
