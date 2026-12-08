-- Traveloop Isolated MySQL 8+ / TiDB Cloud Schema
-- Dedicated database: traveloop_db (never shared with other projects)
-- Separate Auth/Identity tables (users, sessions, audit_logs) and Application Domain tables.

CREATE DATABASE IF NOT EXISTS `traveloop_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `traveloop_db`;

-- ============================================================
-- AUTHENTICATION & SECURITY TABLES
-- ============================================================

CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(36) NOT NULL,
  `email` VARCHAR(254) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `full_name` VARCHAR(120) NOT NULL,
  `avatar_url` TEXT NULL,
  `language` VARCHAR(10) NOT NULL DEFAULT 'en',
  `role` ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  INDEX `idx_users_email_deleted` (`email`, `deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sessions` (
  `id` VARCHAR(36) NOT NULL,
  `user_id` VARCHAR(36) NOT NULL,
  `refresh_token_hash` VARCHAR(128) NOT NULL,
  `user_agent` VARCHAR(512) NULL,
  `ip_address` VARCHAR(64) NULL,
  `expires_at` DATETIME NOT NULL,
  `revoked` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_sessions_user_revoked` (`user_id`, `revoked`, `expires_at`),
  CONSTRAINT `fk_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `password_reset_tokens` (
  `id` VARCHAR(36) NOT NULL,
  `user_id` VARCHAR(36) NOT NULL,
  `token_hash` VARCHAR(128) NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `used_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_prt_token_hash` (`token_hash`),
  INDEX `idx_prt_user` (`user_id`),
  CONSTRAINT `fk_prt_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `user_id` VARCHAR(36) NULL,
  `action` VARCHAR(100) NOT NULL,
  `entity_type` VARCHAR(64) NULL,
  `entity_id` VARCHAR(64) NULL,
  `metadata` TEXT NULL,
  `ip_address` VARCHAR(64) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_audit_user_created` (`user_id`, `created_at`),
  INDEX `idx_audit_created` (`created_at`),
  CONSTRAINT `fk_audit_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- APPLICATION DOMAIN TABLES
-- ============================================================

CREATE TABLE IF NOT EXISTS `countries` (
  `code` VARCHAR(2) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `currency_code` VARCHAR(3) NOT NULL,
  `currency_symbol` VARCHAR(8) NULL,
  `flag_emoji` VARCHAR(16) NULL,
  `region` VARCHAR(64) NULL,
  `cost_index` DOUBLE NULL,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cities` (
  `id` VARCHAR(36) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `country_code` VARCHAR(2) NULL,
  `latitude` DOUBLE NOT NULL,
  `longitude` DOUBLE NOT NULL,
  `osm_id` BIGINT NULL,
  `population` INT NULL,
  `popularity` INT NOT NULL DEFAULT 0,
  `cost_index` DOUBLE NULL,
  `description` TEXT NULL,
  `image_url` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_cities_country` (`country_code`),
  INDEX `idx_cities_name_pop` (`name`, `popularity`),
  CONSTRAINT `fk_cities_country` FOREIGN KEY (`country_code`) REFERENCES `countries` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `activities` (
  `id` VARCHAR(36) NOT NULL,
  `city_id` VARCHAR(36) NULL,
  `name` VARCHAR(180) NOT NULL,
  `category` ENUM('sightseeing', 'food', 'adventure', 'culture', 'nightlife', 'shopping', 'nature', 'other') NOT NULL,
  `description` TEXT NULL,
  `estimated_cost` DOUBLE NOT NULL DEFAULT 0,
  `duration_min` INT NOT NULL DEFAULT 60,
  `latitude` DOUBLE NULL,
  `longitude` DOUBLE NULL,
  `osm_id` BIGINT NULL,
  `image_url` TEXT NULL,
  `source` ENUM('osm', 'user', 'seed') NOT NULL DEFAULT 'seed',
  `created_by` VARCHAR(36) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_activities_city_cat` (`city_id`, `category`),
  INDEX `idx_activities_category` (`category`),
  CONSTRAINT `fk_activities_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_activities_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `trips` (
  `id` VARCHAR(36) NOT NULL,
  `user_id` VARCHAR(36) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `description` TEXT NULL,
  `start_date` VARCHAR(10) NOT NULL,
  `end_date` VARCHAR(10) NOT NULL,
  `cover_image_url` TEXT NULL,
  `budget_limit` DOUBLE NULL,
  `currency_code` VARCHAR(3) NOT NULL DEFAULT 'USD',
  `is_public` TINYINT(1) NOT NULL DEFAULT 0,
  `status` ENUM('planning', 'booked', 'completed', 'archived') NOT NULL DEFAULT 'planning',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_trips_user_deleted` (`user_id`, `deleted_at`),
  INDEX `idx_trips_public` (`is_public`),
  CONSTRAINT `fk_trips_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stops` (
  `id` VARCHAR(36) NOT NULL,
  `trip_id` VARCHAR(36) NOT NULL,
  `city_id` VARCHAR(36) NOT NULL,
  `arrival_date` VARCHAR(10) NOT NULL,
  `departure_date` VARCHAR(10) NOT NULL,
  `order_index` INT NOT NULL,
  `accommodation` VARCHAR(200) NULL,
  `accommodation_cost` DOUBLE NOT NULL DEFAULT 0,
  `transport_cost` DOUBLE NOT NULL DEFAULT 0,
  `meal_cost_per_day` DOUBLE NOT NULL DEFAULT 0,
  `notes` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_stops_trip_order` (`trip_id`, `order_index`),
  CONSTRAINT `fk_stops_trip` FOREIGN KEY (`trip_id`) REFERENCES `trips` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_stops_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stop_activities` (
  `id` VARCHAR(36) NOT NULL,
  `stop_id` VARCHAR(36) NOT NULL,
  `activity_id` VARCHAR(36) NOT NULL,
  `scheduled_date` VARCHAR(10) NULL,
  `scheduled_time` VARCHAR(16) NULL,
  `custom_cost` DOUBLE NULL,
  `notes` TEXT NULL,
  `order_index` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  INDEX `idx_stop_act_stop_order` (`stop_id`, `order_index`),
  CONSTRAINT `fk_stop_act_stop` FOREIGN KEY (`stop_id`) REFERENCES `stops` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_stop_act_activity` FOREIGN KEY (`activity_id`) REFERENCES `activities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `budget_entries` (
  `id` VARCHAR(36) NOT NULL,
  `trip_id` VARCHAR(36) NOT NULL,
  `stop_id` VARCHAR(36) NULL,
  `category` ENUM('transport', 'stay', 'meals', 'activity', 'shopping', 'misc') NOT NULL,
  `amount` DOUBLE NOT NULL,
  `currency_code` VARCHAR(3) NOT NULL DEFAULT 'USD',
  `description` VARCHAR(255) NULL,
  `entry_date` VARCHAR(10) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_budget_trip_cat` (`trip_id`, `category`),
  CONSTRAINT `fk_budget_trip` FOREIGN KEY (`trip_id`) REFERENCES `trips` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_budget_stop` FOREIGN KEY (`stop_id`) REFERENCES `stops` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `packing_items` (
  `id` VARCHAR(36) NOT NULL,
  `trip_id` VARCHAR(36) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `category` ENUM('clothing', 'documents', 'electronics', 'toiletries', 'medication', 'misc') NOT NULL DEFAULT 'misc',
  `is_packed` TINYINT(1) NOT NULL DEFAULT 0,
  `quantity` INT NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_packing_trip_packed` (`trip_id`, `is_packed`),
  CONSTRAINT `fk_packing_trip` FOREIGN KEY (`trip_id`) REFERENCES `trips` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `trip_notes` (
  `id` VARCHAR(36) NOT NULL,
  `trip_id` VARCHAR(36) NOT NULL,
  `stop_id` VARCHAR(36) NULL,
  `title` VARCHAR(150) NULL,
  `body` TEXT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_notes_trip` (`trip_id`),
  CONSTRAINT `fk_notes_trip` FOREIGN KEY (`trip_id`) REFERENCES `trips` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_notes_stop` FOREIGN KEY (`stop_id`) REFERENCES `stops` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `public_itineraries` (
  `id` VARCHAR(36) NOT NULL,
  `trip_id` VARCHAR(36) NOT NULL,
  `slug` VARCHAR(100) NOT NULL,
  `view_count` INT NOT NULL DEFAULT 0,
  `clone_count` INT NOT NULL DEFAULT 0,
  `published_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_public_trip` (`trip_id`),
  UNIQUE KEY `uq_public_slug` (`slug`),
  INDEX `idx_public_slug` (`slug`),
  INDEX `idx_public_views` (`view_count`),
  CONSTRAINT `fk_public_trip` FOREIGN KEY (`trip_id`) REFERENCES `trips` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `saved_destinations` (
  `user_id` VARCHAR(36) NOT NULL,
  `city_id` VARCHAR(36) NOT NULL,
  `saved_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`, `city_id`),
  UNIQUE KEY `pk_saved_dest` (`user_id`, `city_id`),
  CONSTRAINT `fk_saved_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_saved_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `trip_clones` (
  `id` VARCHAR(36) NOT NULL,
  `source_trip_id` VARCHAR(36) NOT NULL,
  `cloned_trip_id` VARCHAR(36) NOT NULL,
  `cloned_by` VARCHAR(36) NOT NULL,
  `cloned_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_clones_source` (`source_trip_id`),
  INDEX `idx_clones_user` (`cloned_by`),
  CONSTRAINT `fk_clones_source` FOREIGN KEY (`source_trip_id`) REFERENCES `trips` (`id`),
  CONSTRAINT `fk_clones_cloned` FOREIGN KEY (`cloned_trip_id`) REFERENCES `trips` (`id`),
  CONSTRAINT `fk_clones_user` FOREIGN KEY (`cloned_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
