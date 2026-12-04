-- Fresh installs only. Existing tables require docs/database-migration.md.
CREATE DATABASE IF NOT EXISTS inventory_db CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci;
USE inventory_db;

CREATE TABLE IF NOT EXISTS items (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci NOT NULL,
    category VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci NOT NULL,
    quantity INT NOT NULL,
    item_condition VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_items_identity (name, category, item_condition),
    CONSTRAINT items_quantity_nonnegative CHECK (quantity >= 0),
    CONSTRAINT items_condition_valid CHECK (
        CAST(item_condition AS BINARY) IN ('good', 'damaged', 'maintenance')
    )
) ENGINE = InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci;
