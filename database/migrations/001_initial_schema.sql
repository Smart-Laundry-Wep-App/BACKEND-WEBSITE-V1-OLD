-- ============================================================================
-- SCA Smart Laundry — Relational Database Schema (MySQL 8.0+ / InnoDB UTF8MB4)
-- Migration: 001_initial_schema.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `version` VARCHAR(100) NOT NULL PRIMARY KEY,
  `applied_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `id_sequences` (
  `name` VARCHAR(64) NOT NULL PRIMARY KEY,
  `current_val` BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `id_sequences` (`name`, `current_val`) VALUES ('orders', 8920), ('payments', 1000);

CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `name` VARCHAR(150) NOT NULL,
  `username` VARCHAR(80) NOT NULL,
  `email` VARCHAR(150) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` VARCHAR(50) NOT NULL DEFAULT 'USER',
  `phone` VARCHAR(40) NOT NULL DEFAULT '',
  `branch` VARCHAR(120) NOT NULL DEFAULT 'Pelanggan Mobile',
  `avatar` VARCHAR(255) DEFAULT '/logo.png',
  `avatar_url` LONGTEXT NULL,
  `province` VARCHAR(100) NOT NULL DEFAULT 'Jawa Timur',
  `city` VARCHAR(100) NOT NULL DEFAULT 'Kota Malang',
  `address` VARCHAR(500) NOT NULL DEFAULT '',
  `address_detail` VARCHAR(255) NOT NULL DEFAULT '',
  `latitude` DECIMAL(10,8) NOT NULL DEFAULT -7.98260000,
  `longitude` DECIMAL(11,8) NOT NULL DEFAULT 112.63080000,
  `language` VARCHAR(50) NOT NULL DEFAULT 'Indonesia (INA)',
  `notification_settings` JSON NULL,
  `auth_provider` VARCHAR(30) NOT NULL DEFAULT 'local',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY `uq_users_username` (`username`),
  UNIQUE KEY `uq_users_email` (`email`),
  INDEX `idx_users_role` (`role`),
  INDEX `idx_users_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `services` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `name` VARCHAR(150) NOT NULL,
  `category` VARCHAR(60) NOT NULL DEFAULT 'Kiloan',
  `price` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `unit` VARCHAR(30) NOT NULL DEFAULT 'kg',
  `estimated_hours` INT NOT NULL DEFAULT 24,
  `description` TEXT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `popular` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX `idx_services_category_active` (`category`, `is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `promos` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `code` VARCHAR(64) NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `discount_type` ENUM('percentage', 'fixed', 'free_shipping') NOT NULL DEFAULT 'percentage',
  `discount_value` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `min_transaction` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `max_discount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `valid_until` VARCHAR(40) NOT NULL DEFAULT '2026-12-31',
  `claim_count` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `description` TEXT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY `uq_promos_code` (`code`),
  INDEX `idx_promos_active` (`is_active`, `valid_until`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `orders` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `order_code` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(64) NULL,
  `customer` VARCHAR(150) NOT NULL,
  `phone` VARCHAR(40) NOT NULL DEFAULT '',
  `service_id` VARCHAR(64) NULL,
  `service` VARCHAR(150) NOT NULL,
  `service_name` VARCHAR(150) NOT NULL,
  `category_type` VARCHAR(40) NOT NULL DEFAULT 'pickup_outlet',
  `delivery` TINYINT(1) NOT NULL DEFAULT 0,
  `delivery_address` VARCHAR(500) NULL,
  `weighing_method` VARCHAR(30) NOT NULL DEFAULT 'self',
  `weight` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `quantity` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `unit` VARCHAR(30) NOT NULL DEFAULT 'kg',
  `price_per_kg` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `price_per_unit` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `subtotal` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `delivery_fee` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `discount_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `promo_code` VARCHAR(64) NULL,
  `total_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `total_price` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `pickup_date` VARCHAR(40) NULL,
  `pickup_time` VARCHAR(60) NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'Pending',
  `payment_status` VARCHAR(40) NOT NULL DEFAULT 'Belum Bayar',
  `payment_method` VARCHAR(60) NOT NULL DEFAULT 'QRIS',
  `notes` TEXT NULL,
  `tracking_json` JSON NULL,
  `estimated_completion` VARCHAR(64) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY `uq_orders_code` (`order_code`),
  INDEX `idx_orders_user_created` (`user_id`, `created_at`),
  INDEX `idx_orders_status` (`status`),
  INDEX `idx_orders_service_id` (`service_id`),
  CONSTRAINT `fk_orders_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_orders_service` FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payments` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `order_id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(64) NULL,
  `customer` VARCHAR(150) NOT NULL DEFAULT '',
  `amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `method` VARCHAR(60) NOT NULL DEFAULT 'QRIS',
  `status` VARCHAR(40) NOT NULL DEFAULT 'Belum Bayar',
  `paid_at` DATETIME(3) NULL,
  `reference_number` VARCHAR(120) NULL,
  `external_id` VARCHAR(120) NULL,
  `snap_token` VARCHAR(255) NULL,
  `checkout_url` TEXT NULL,
  `provider` VARCHAR(50) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX `idx_payments_order` (`order_id`),
  INDEX `idx_payments_status_created` (`status`, `created_at`),
  INDEX `idx_payments_external_id` (`external_id`),
  CONSTRAINT `fk_payments_order` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_payments_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `order_id` VARCHAR(64) NULL,
  `user_id` VARCHAR(64) NULL,
  `title` VARCHAR(200) NOT NULL,
  `message` TEXT NOT NULL,
  `recipient` VARCHAR(180) NOT NULL DEFAULT 'Semua Pelanggan',
  `channel` VARCHAR(50) NOT NULL DEFAULT 'In-App',
  `status` VARCHAR(40) NOT NULL DEFAULT 'Terkirim',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX `idx_notifications_user_created` (`user_id`, `created_at`),
  INDEX `idx_notifications_order` (`order_id`),
  CONSTRAINT `fk_notifications_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `operational_hours` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `day_name` VARCHAR(40) NOT NULL,
  `open_time` VARCHAR(20) NOT NULL DEFAULT '06.00',
  `close_time` VARCHAR(20) NOT NULL DEFAULT '21.00',
  `is_open` TINYINT(1) NOT NULL DEFAULT 1,
  `note` VARCHAR(120) NOT NULL DEFAULT 'Buka Setiap Hari',
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX `idx_hours_sort` (`sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `promo_claims` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `user_id` VARCHAR(64) NOT NULL,
  `promo_id` VARCHAR(64) NOT NULL,
  `code` VARCHAR(64) NOT NULL,
  `claimed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY `uq_promo_claims_user_code` (`user_id`, `code`),
  INDEX `idx_promo_claims_promo` (`promo_id`),
  CONSTRAINT `fk_promo_claims_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_promo_claims_promo` FOREIGN KEY (`promo_id`) REFERENCES `promos`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `chat_messages` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `user_id` VARCHAR(64) NULL,
  `sender` ENUM('user', 'bot') NOT NULL,
  `message` TEXT NOT NULL,
  `has_order_widget` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `idx_chat_user_created` (`user_id`, `created_at`),
  CONSTRAINT `fk_chat_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `revoked_tokens` (
  `jti` VARCHAR(128) NOT NULL PRIMARY KEY,
  `user_id` VARCHAR(64) NULL,
  `expires_at` DATETIME(3) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `idx_revoked_expires` (`expires_at`),
  CONSTRAINT `fk_revoked_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `actor_id` VARCHAR(64) NULL,
  `action` VARCHAR(100) NOT NULL,
  `entity_type` VARCHAR(60) NOT NULL,
  `entity_id` VARCHAR(80) NOT NULL,
  `metadata` JSON NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `idx_audit_entity` (`entity_type`, `entity_id`),
  INDEX `idx_audit_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
