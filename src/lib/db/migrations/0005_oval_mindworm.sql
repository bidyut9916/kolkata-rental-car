ALTER TABLE `bookings` ADD `customer_email_status` text DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE `bookings` ADD `admin_email_status` text DEFAULT 'pending' NOT NULL;