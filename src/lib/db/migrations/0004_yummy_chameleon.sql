ALTER TABLE `bookings` ADD `booking_session_id` text;--> statement-breakpoint
ALTER TABLE `bookings` ADD `idempotency_key` text;--> statement-breakpoint
CREATE INDEX `bookings_booking_session_id_idx` ON `bookings` (`booking_session_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_idempotency_key_unique` ON `bookings` (`idempotency_key`) WHERE "bookings"."idempotency_key" IS NOT NULL;