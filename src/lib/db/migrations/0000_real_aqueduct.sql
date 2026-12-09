CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `account_userId_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_userId_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE TABLE `two_factor` (
	`id` text PRIMARY KEY NOT NULL,
	`secret` text NOT NULL,
	`backup_codes` text NOT NULL,
	`user_id` text NOT NULL,
	`verified` integer DEFAULT true,
	`failed_verification_count` integer DEFAULT 0,
	`locked_until` integer,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `twoFactor_secret_idx` ON `two_factor` (`secret`);--> statement-breakpoint
CREATE INDEX `twoFactor_userId_idx` ON `two_factor` (`user_id`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`two_factor_enabled` integer DEFAULT false,
	`role` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);--> statement-breakpoint
CREATE TABLE `addons` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`price` integer NOT NULL,
	`description` text NOT NULL,
	`is_enabled` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "addons_price_nonnegative" CHECK("addons"."price" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `addons_key_unique` ON `addons` (`key`);--> statement-breakpoint
CREATE TABLE `admin_audit_log` (
	`id` text PRIMARY KEY NOT NULL,
	`admin_id` text NOT NULL,
	`action` text NOT NULL,
	`target_type` text,
	`target_id` text,
	`ip` text,
	`details_json` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`admin_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `admin_audit_log_admin_created_idx` ON `admin_audit_log` (`admin_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `admin_audit_log_target_idx` ON `admin_audit_log` (`target_type`,`target_id`);--> statement-breakpoint
CREATE TABLE `booking_activity` (
	`id` text PRIMARY KEY NOT NULL,
	`booking_id` text NOT NULL,
	`event_type` text NOT NULL,
	`actor_type` text NOT NULL,
	`actor_id` text,
	`ip` text,
	`gps_lat` real,
	`gps_lng` real,
	`gps_accuracy_m` real,
	`device_json` text,
	`details_json` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `booking_activity_booking_id_idx` ON `booking_activity` (`booking_id`);--> statement-breakpoint
CREATE INDEX `booking_activity_actor_id_idx` ON `booking_activity` (`actor_id`);--> statement-breakpoint
CREATE INDEX `booking_activity_created_at_idx` ON `booking_activity` (`created_at`);--> statement-breakpoint
CREATE TABLE `booking_addons` (
	`id` text PRIMARY KEY NOT NULL,
	`booking_id` text NOT NULL,
	`addon_id` text NOT NULL,
	`name_snapshot` text NOT NULL,
	`price_snapshot` integer NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`addon_id`) REFERENCES `addons`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "booking_addons_price_nonnegative" CHECK("booking_addons"."price_snapshot" >= 0)
);
--> statement-breakpoint
CREATE INDEX `booking_addons_booking_id_idx` ON `booking_addons` (`booking_id`);--> statement-breakpoint
CREATE INDEX `booking_addons_addon_id_idx` ON `booking_addons` (`addon_id`);--> statement-breakpoint
CREATE TABLE `booking_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`booking_id` text NOT NULL,
	`type` text NOT NULL,
	`r2_key` text NOT NULL,
	`mime` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "booking_documents_size_nonnegative" CHECK("booking_documents"."size_bytes" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `booking_documents_r2_key_unique` ON `booking_documents` (`r2_key`);--> statement-breakpoint
CREATE INDEX `booking_documents_booking_id_idx` ON `booking_documents` (`booking_id`);--> statement-breakpoint
CREATE INDEX `booking_documents_created_at_idx` ON `booking_documents` (`created_at`);--> statement-breakpoint
CREATE INDEX `booking_documents_deleted_at_idx` ON `booking_documents` (`deleted_at`);--> statement-breakpoint
CREATE TABLE `booking_stops` (
	`id` text PRIMARY KEY NOT NULL,
	`start_at` integer NOT NULL,
	`end_at` integer NOT NULL,
	`reason` text NOT NULL,
	`is_active` integer DEFAULT false NOT NULL,
	`created_by` text NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "booking_stops_valid_period" CHECK("booking_stops"."end_at" > "booking_stops"."start_at")
);
--> statement-breakpoint
CREATE INDEX `booking_stops_period_idx` ON `booking_stops` (`start_at`,`end_at`);--> statement-breakpoint
CREATE INDEX `booking_stops_created_by_idx` ON `booking_stops` (`created_by`);--> statement-breakpoint
CREATE TABLE `booking_tech` (
	`id` text PRIMARY KEY NOT NULL,
	`booking_id` text NOT NULL,
	`ip` text,
	`gps_lat` real,
	`gps_lng` real,
	`gps_accuracy_m` real,
	`gps_permission` text,
	`timezone` text,
	`browser` text,
	`os` text,
	`device_type` text,
	`user_agent` text,
	`session_ref` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `booking_tech_booking_id_unique` ON `booking_tech` (`booking_id`);--> statement-breakpoint
CREATE INDEX `booking_tech_created_at_idx` ON `booking_tech` (`created_at`);--> statement-breakpoint
CREATE TABLE `bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`booking_ref` text NOT NULL,
	`customer_id` text NOT NULL,
	`car_id` text NOT NULL,
	`pickup_location_id` text NOT NULL,
	`drop_location_id` text NOT NULL,
	`start_at` integer NOT NULL,
	`end_at` integer NOT NULL,
	`full_days` integer NOT NULL,
	`extra_hours` integer NOT NULL,
	`price_snapshot_json` text NOT NULL,
	`base_amount` integer NOT NULL,
	`extra_hour_amount` integer NOT NULL,
	`pickup_fee` integer NOT NULL,
	`drop_fee` integer NOT NULL,
	`addons_amount` integer NOT NULL,
	`discount_amount` integer DEFAULT 0 NOT NULL,
	`total_amount` integer NOT NULL,
	`payment_method` text NOT NULL,
	`payment_status` text DEFAULT 'unpaid' NOT NULL,
	`amount_received` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`terms_version_id` text NOT NULL,
	`terms_accepted_at` integer NOT NULL,
	`email_verified_at` integer NOT NULL,
	`hold_expires_at` integer,
	`cancel_reason` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`car_id`) REFERENCES `cars`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`pickup_location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`drop_location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`terms_version_id`) REFERENCES `terms_versions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "bookings_valid_period" CHECK("bookings"."end_at" > "bookings"."start_at"),
	CONSTRAINT "bookings_nonnegative_money" CHECK("bookings"."base_amount" >= 0 AND "bookings"."extra_hour_amount" >= 0 AND "bookings"."pickup_fee" >= 0 AND "bookings"."drop_fee" >= 0 AND "bookings"."addons_amount" >= 0 AND "bookings"."discount_amount" >= 0 AND "bookings"."total_amount" >= 0 AND "bookings"."amount_received" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_booking_ref_unique` ON `bookings` (`booking_ref`);--> statement-breakpoint
CREATE INDEX `bookings_customer_id_idx` ON `bookings` (`customer_id`);--> statement-breakpoint
CREATE INDEX `bookings_car_period_idx` ON `bookings` (`car_id`,`start_at`,`end_at`);--> statement-breakpoint
CREATE INDEX `bookings_pickup_location_idx` ON `bookings` (`pickup_location_id`);--> statement-breakpoint
CREATE INDEX `bookings_drop_location_idx` ON `bookings` (`drop_location_id`);--> statement-breakpoint
CREATE INDEX `bookings_status_idx` ON `bookings` (`status`);--> statement-breakpoint
CREATE INDEX `bookings_created_at_idx` ON `bookings` (`created_at`);--> statement-breakpoint
CREATE INDEX `bookings_updated_at_idx` ON `bookings` (`updated_at`);--> statement-breakpoint
CREATE INDEX `bookings_hold_expires_at_idx` ON `bookings` (`hold_expires_at`);--> statement-breakpoint
CREATE INDEX `bookings_terms_accepted_at_idx` ON `bookings` (`terms_accepted_at`);--> statement-breakpoint
CREATE INDEX `bookings_email_verified_at_idx` ON `bookings` (`email_verified_at`);--> statement-breakpoint
CREATE TABLE `car_images` (
	`id` text PRIMARY KEY NOT NULL,
	`car_id` text NOT NULL,
	`url` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`car_id`) REFERENCES `cars`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `car_images_car_id_idx` ON `car_images` (`car_id`);--> statement-breakpoint
CREATE TABLE `cars` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`brand` text NOT NULL,
	`model` text NOT NULL,
	`main_image_url` text NOT NULL,
	`daily_rate` integer NOT NULL,
	`mileage_kmpl` real,
	`fuel_type` text NOT NULL,
	`transmission` text NOT NULL,
	`seats` integer NOT NULL,
	`ac` integer DEFAULT false NOT NULL,
	`body_type` text NOT NULL,
	`description` text NOT NULL,
	`features_json` text DEFAULT '[]' NOT NULL,
	`registration_no` text NOT NULL,
	`display_order` integer DEFAULT 0 NOT NULL,
	`is_active` integer DEFAULT false NOT NULL,
	`is_archived` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT "cars_daily_rate_nonnegative" CHECK("cars"."daily_rate" >= 0),
	CONSTRAINT "cars_seats_positive" CHECK("cars"."seats" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cars_slug_unique` ON `cars` (`slug`);--> statement-breakpoint
CREATE INDEX `cars_active_order_idx` ON `cars` (`is_active`,`display_order`);--> statement-breakpoint
CREATE INDEX `cars_created_at_idx` ON `cars` (`created_at`);--> statement-breakpoint
CREATE INDEX `cars_updated_at_idx` ON `cars` (`updated_at`);--> statement-breakpoint
CREATE TABLE `cleanup_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`option` text NOT NULL,
	`preview_json` text NOT NULL,
	`status` text DEFAULT 'previewed' NOT NULL,
	`created_by` text NOT NULL,
	`executed_at` integer,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `cleanup_jobs_created_by_idx` ON `cleanup_jobs` (`created_by`);--> statement-breakpoint
CREATE INDEX `cleanup_jobs_status_idx` ON `cleanup_jobs` (`status`);--> statement-breakpoint
CREATE INDEX `cleanup_jobs_executed_at_idx` ON `cleanup_jobs` (`executed_at`);--> statement-breakpoint
CREATE TABLE `customers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`email` text NOT NULL,
	`whatsapp` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `customers_email_phone_unique` ON `customers` (`email`,`phone`);--> statement-breakpoint
CREATE INDEX `customers_created_at_idx` ON `customers` (`created_at`);--> statement-breakpoint
CREATE TABLE `email_otps` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`code_hash` text NOT NULL,
	`booking_session_id` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`expires_at` integer NOT NULL,
	`verified_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `email_otps_email_idx` ON `email_otps` (`email`);--> statement-breakpoint
CREATE INDEX `email_otps_booking_session_idx` ON `email_otps` (`booking_session_id`);--> statement-breakpoint
CREATE INDEX `email_otps_expires_at_idx` ON `email_otps` (`expires_at`);--> statement-breakpoint
CREATE INDEX `email_otps_verified_at_idx` ON `email_otps` (`verified_at`);--> statement-breakpoint
CREATE INDEX `email_otps_created_at_idx` ON `email_otps` (`created_at`);--> statement-breakpoint
CREATE TABLE `handover_photos` (
	`id` text PRIMARY KEY NOT NULL,
	`customer_name` text NOT NULL,
	`car_name` text NOT NULL,
	`customer_photo_url` text NOT NULL,
	`car_photo_url` text NOT NULL,
	`caption` text,
	`permission_confirmed` integer DEFAULT false NOT NULL,
	`is_enabled` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `handover_photos_enabled_order_idx` ON `handover_photos` (`is_enabled`,`sort_order`);--> statement-breakpoint
CREATE TABLE `locations` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`address` text NOT NULL,
	`lat` real,
	`lng` real,
	`maps_url` text,
	`charge` integer DEFAULT 0 NOT NULL,
	`is_free` integer DEFAULT false NOT NULL,
	`image_url` text,
	`is_active` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "locations_charge_nonnegative" CHECK("locations"."charge" >= 0)
);
--> statement-breakpoint
CREATE TABLE `notification_settings` (
	`id` integer PRIMARY KEY DEFAULT 1 NOT NULL,
	`admin_email` text NOT NULL,
	`pending_email` text,
	`pending_code_hash` text,
	`verified_at` integer,
	CONSTRAINT "notification_settings_singleton_id" CHECK("notification_settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `payments` (
	`id` text PRIMARY KEY NOT NULL,
	`booking_id` text NOT NULL,
	`provider` text NOT NULL,
	`provider_order_id` text,
	`provider_payment_id` text,
	`amount` integer NOT NULL,
	`status` text NOT NULL,
	`raw_event_json` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "payments_amount_nonnegative" CHECK("payments"."amount" >= 0)
);
--> statement-breakpoint
CREATE INDEX `payments_booking_id_idx` ON `payments` (`booking_id`);--> statement-breakpoint
CREATE INDEX `payments_created_at_idx` ON `payments` (`created_at`);--> statement-breakpoint
CREATE TABLE `pricing_settings` (
	`id` integer PRIMARY KEY DEFAULT 1 NOT NULL,
	`extra_hour_rate` integer DEFAULT 0 NOT NULL,
	`extra_hour_cap_rule` text DEFAULT 'daily_rate' NOT NULL,
	`min_rental_hours` integer DEFAULT 24 NOT NULL,
	`buffer_hours` integer DEFAULT 0 NOT NULL,
	`cancellation_rules_json` text DEFAULT '{}' NOT NULL,
	`additional_driver_fee` integer DEFAULT 0 NOT NULL,
	`additional_driver_enabled` integer DEFAULT false NOT NULL,
	CONSTRAINT "pricing_settings_singleton_id" CHECK("pricing_settings"."id" = 1),
	CONSTRAINT "pricing_settings_nonnegative_amounts" CHECK("pricing_settings"."extra_hour_rate" >= 0 AND "pricing_settings"."additional_driver_fee" >= 0)
);
--> statement-breakpoint
CREATE TABLE `review_summary` (
	`id` integer PRIMARY KEY DEFAULT 1 NOT NULL,
	`avg_rating` real DEFAULT 0 NOT NULL,
	`review_count` integer DEFAULT 0 NOT NULL,
	`write_review_url` text,
	`read_all_url` text,
	`mode` text DEFAULT 'manual' NOT NULL,
	CONSTRAINT "review_summary_singleton_id" CHECK("review_summary"."id" = 1),
	CONSTRAINT "review_summary_nonnegative" CHECK("review_summary"."avg_rating" >= 0 AND "review_summary"."avg_rating" <= 5 AND "review_summary"."review_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`avatar_url` text,
	`rating` real NOT NULL,
	`text` text NOT NULL,
	`review_date` integer NOT NULL,
	`rented_car` text,
	`google_url` text,
	`screenshot_url` text,
	`is_enabled` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "reviews_rating_range" CHECK("reviews"."rating" >= 0 AND "reviews"."rating" <= 5)
);
--> statement-breakpoint
CREATE INDEX `reviews_review_date_idx` ON `reviews` (`review_date`);--> statement-breakpoint
CREATE INDEX `reviews_enabled_order_idx` ON `reviews` (`is_enabled`,`sort_order`);--> statement-breakpoint
CREATE TABLE `service_blocks` (
	`id` text PRIMARY KEY NOT NULL,
	`car_id` text NOT NULL,
	`start_at` integer NOT NULL,
	`end_at` integer NOT NULL,
	`reason` text NOT NULL,
	`customer_message` text,
	`status` text DEFAULT 'scheduled' NOT NULL,
	`ended_early_at` integer,
	`created_by` text NOT NULL,
	FOREIGN KEY (`car_id`) REFERENCES `cars`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "service_blocks_valid_period" CHECK("service_blocks"."end_at" > "service_blocks"."start_at")
);
--> statement-breakpoint
CREATE INDEX `service_blocks_car_period_idx` ON `service_blocks` (`car_id`,`start_at`,`end_at`);--> statement-breakpoint
CREATE INDEX `service_blocks_created_by_idx` ON `service_blocks` (`created_by`);--> statement-breakpoint
CREATE INDEX `service_blocks_ended_early_idx` ON `service_blocks` (`ended_early_at`);--> statement-breakpoint
CREATE TABLE `site_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value_json` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `spots` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`image_url` text NOT NULL,
	`description` text NOT NULL,
	`from_label` text NOT NULL,
	`to_label` text NOT NULL,
	`distance_km` real,
	`maps_url` text,
	`is_enabled` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `spots_enabled_order_idx` ON `spots` (`is_enabled`,`sort_order`);--> statement-breakpoint
CREATE TABLE `storage_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`service` text NOT NULL,
	`used_bytes` integer NOT NULL,
	`limit_bytes` integer NOT NULL,
	`object_count` integer NOT NULL,
	`checked_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`warned_at` integer,
	CONSTRAINT "storage_snapshots_nonnegative" CHECK("storage_snapshots"."used_bytes" >= 0 AND "storage_snapshots"."limit_bytes" > 0 AND "storage_snapshots"."object_count" >= 0)
);
--> statement-breakpoint
CREATE INDEX `storage_snapshots_service_checked_idx` ON `storage_snapshots` (`service`,`checked_at`);--> statement-breakpoint
CREATE TABLE `terms_drafts` (
	`id` text PRIMARY KEY NOT NULL,
	`content_json` text NOT NULL,
	`generated_from_changes_json` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `terms_drafts_created_at_idx` ON `terms_drafts` (`created_at`);--> statement-breakpoint
CREATE TABLE `terms_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`version_no` integer NOT NULL,
	`content_json` text NOT NULL,
	`published_by` text NOT NULL,
	`published_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`is_current` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`published_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `terms_versions_version_no_unique` ON `terms_versions` (`version_no`);--> statement-breakpoint
CREATE INDEX `terms_versions_published_by_idx` ON `terms_versions` (`published_by`);--> statement-breakpoint
CREATE INDEX `terms_versions_published_at_idx` ON `terms_versions` (`published_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `terms_versions_single_current_idx` ON `terms_versions` (`is_current`) WHERE "terms_versions"."is_current" = 1;