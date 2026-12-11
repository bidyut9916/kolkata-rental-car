import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { user } from "./auth-schema.generated";

type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

const utcMillis = (name: string) =>
  integer(name)
    .notNull()
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`);
const updatedMillis = (name: string) => utcMillis(name).$onUpdate(() => Date.now());
const boolean = (name: string) => integer(name, { mode: "boolean" }).notNull().default(false);
const json = <T extends JsonValue>(name: string) => text(name, { mode: "json" }).$type<T>();

export const cars = sqliteTable(
  "cars",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    brand: text("brand").notNull(),
    model: text("model").notNull(),
    mainImageUrl: text("main_image_url").notNull(),
    dailyRate: integer("daily_rate").notNull(),
    mileageKmpl: real("mileage_kmpl"),
    fuelType: text("fuel_type").notNull(),
    transmission: text("transmission").notNull(),
    seats: integer("seats").notNull(),
    ac: boolean("ac"),
    bodyType: text("body_type").notNull(),
    description: text("description").notNull(),
    featuresJson: json<string[]>("features_json").notNull().default(sql`'[]'`),
    registrationNo: text("registration_no").notNull(),
    displayOrder: integer("display_order").notNull().default(0),
    isActive: boolean("is_active"),
    isArchived: boolean("is_archived"),
    createdAt: utcMillis("created_at"),
    updatedAt: updatedMillis("updated_at"),
  },
  (table) => [
    check("cars_daily_rate_nonnegative", sql`${table.dailyRate} >= 0`),
    check("cars_seats_positive", sql`${table.seats} > 0`),
    index("cars_active_order_idx").on(table.isActive, table.displayOrder),
    index("cars_created_at_idx").on(table.createdAt),
    index("cars_updated_at_idx").on(table.updatedAt),
  ],
);

export const carImages = sqliteTable(
  "car_images",
  {
    id: text("id").primaryKey(),
    carId: text("car_id").notNull().references(() => cars.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [index("car_images_car_id_idx").on(table.carId)],
);

export const locations = sqliteTable(
  "locations",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    address: text("address").notNull(),
    lat: real("lat"),
    lng: real("lng"),
    mapsUrl: text("maps_url"),
    charge: integer("charge").notNull().default(0),
    isFree: boolean("is_free"),
    imageUrl: text("image_url"),
    isActive: boolean("is_active"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [check("locations_charge_nonnegative", sql`${table.charge} >= 0`)],
);

export const customers = sqliteTable(
  "customers",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email").notNull(),
    whatsapp: text("whatsapp").notNull(),
    createdAt: utcMillis("created_at"),
  },
  (table) => [
    uniqueIndex("customers_email_phone_unique").on(table.email, table.phone),
    index("customers_created_at_idx").on(table.createdAt),
  ],
);

export const termsVersions = sqliteTable(
  "terms_versions",
  {
    id: text("id").primaryKey(),
    versionNo: integer("version_no").notNull().unique(),
    contentJson: json<JsonValue>("content_json").notNull(),
    publishedBy: text("published_by").notNull().references(() => user.id, { onDelete: "restrict" }),
    publishedAt: utcMillis("published_at"),
    isCurrent: boolean("is_current"),
  },
  (table) => [
    index("terms_versions_published_by_idx").on(table.publishedBy),
    index("terms_versions_published_at_idx").on(table.publishedAt),
    uniqueIndex("terms_versions_single_current_idx").on(table.isCurrent).where(sql`${table.isCurrent} = 1`),
  ],
);

export const termsDrafts = sqliteTable(
  "terms_drafts",
  {
    id: text("id").primaryKey(),
    contentJson: json<JsonValue>("content_json").notNull(),
    generatedFromChangesJson: json<JsonValue>("generated_from_changes_json"),
    createdAt: utcMillis("created_at"),
  },
  (table) => [index("terms_drafts_created_at_idx").on(table.createdAt)],
);

export const addons = sqliteTable(
  "addons",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull().unique(),
    name: text("name").notNull(),
    price: integer("price").notNull(),
    description: text("description").notNull(),
    isEnabled: boolean("is_enabled"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [check("addons_price_nonnegative", sql`${table.price} >= 0`)],
);

export const pricingSettings = sqliteTable(
  "pricing_settings",
  {
    id: integer("id").primaryKey().default(1),
    extraHourRate: integer("extra_hour_rate").notNull().default(0),
    extraHourCapRule: text("extra_hour_cap_rule").notNull().default("daily_rate"),
    minRentalHours: integer("min_rental_hours").notNull().default(24),
    bufferHours: integer("buffer_hours").notNull().default(0),
    cancellationRulesJson: json<JsonValue>("cancellation_rules_json").notNull().default(sql`'{}'`),
    additionalDriverFee: integer("additional_driver_fee").notNull().default(0),
    additionalDriverEnabled: boolean("additional_driver_enabled"),
  },
  (table) => [
    check("pricing_settings_singleton_id", sql`${table.id} = 1`),
    check("pricing_settings_nonnegative_amounts", sql`${table.extraHourRate} >= 0 AND ${table.additionalDriverFee} >= 0`),
  ],
);

export const bookings = sqliteTable(
  "bookings",
  {
    id: text("id").primaryKey(),
    bookingRef: text("booking_ref").notNull().unique(),
    bookingSessionId: text("booking_session_id"),
    idempotencyKey: text("idempotency_key"),
    customerId: text("customer_id").notNull().references(() => customers.id, { onDelete: "restrict" }),
    carId: text("car_id").notNull().references(() => cars.id, { onDelete: "restrict" }),
    pickupLocationId: text("pickup_location_id").notNull().references(() => locations.id, { onDelete: "restrict" }),
    dropLocationId: text("drop_location_id").notNull().references(() => locations.id, { onDelete: "restrict" }),
    startAt: integer("start_at").notNull(),
    endAt: integer("end_at").notNull(),
    fullDays: integer("full_days").notNull(),
    extraHours: integer("extra_hours").notNull(),
    priceSnapshotJson: json<JsonValue>("price_snapshot_json").notNull(),
    baseAmount: integer("base_amount").notNull(),
    extraHourAmount: integer("extra_hour_amount").notNull(),
    pickupFee: integer("pickup_fee").notNull(),
    dropFee: integer("drop_fee").notNull(),
    addonsAmount: integer("addons_amount").notNull(),
    discountAmount: integer("discount_amount").notNull().default(0),
    totalAmount: integer("total_amount").notNull(),
    paymentMethod: text("payment_method", { enum: ["online", "pay_at_pickup"] }).notNull(),
    paymentStatus: text("payment_status", { enum: ["unpaid", "partial", "paid", "refunded"] }).notNull().default("unpaid"),
    amountReceived: integer("amount_received").notNull().default(0),
    status: text("status", {
      enum: ["pending", "awaiting_verification", "awaiting_payment", "confirmed", "vehicle_handed_over", "ongoing", "returned", "completed", "cancelled", "rejected"],
    }).notNull().default("pending"),
    termsVersionId: text("terms_version_id").notNull().references(() => termsVersions.id, { onDelete: "restrict" }),
    termsAcceptedAt: integer("terms_accepted_at").notNull(),
    emailVerifiedAt: integer("email_verified_at").notNull(),
    customerEmailStatus: text("customer_email_status", { enum: ["pending", "sent", "failed"] }).notNull().default("pending"),
    adminEmailStatus: text("admin_email_status", { enum: ["pending", "sent", "failed"] }).notNull().default("pending"),
    holdExpiresAt: integer("hold_expires_at"),
    cancelReason: text("cancel_reason"),
    createdAt: utcMillis("created_at"),
    updatedAt: updatedMillis("updated_at"),
  },
  (table) => [
    check("bookings_valid_period", sql`${table.endAt} > ${table.startAt}`),
    check("bookings_nonnegative_money", sql`${table.baseAmount} >= 0 AND ${table.extraHourAmount} >= 0 AND ${table.pickupFee} >= 0 AND ${table.dropFee} >= 0 AND ${table.addonsAmount} >= 0 AND ${table.discountAmount} >= 0 AND ${table.totalAmount} >= 0 AND ${table.amountReceived} >= 0`),
    index("bookings_customer_id_idx").on(table.customerId),
    index("bookings_booking_session_id_idx").on(table.bookingSessionId),
    uniqueIndex("bookings_idempotency_key_unique").on(table.idempotencyKey).where(sql`${table.idempotencyKey} IS NOT NULL`),
    index("bookings_car_period_idx").on(table.carId, table.startAt, table.endAt),
    index("bookings_pickup_location_idx").on(table.pickupLocationId),
    index("bookings_drop_location_idx").on(table.dropLocationId),
    index("bookings_status_idx").on(table.status),
    index("bookings_created_at_idx").on(table.createdAt),
    index("bookings_updated_at_idx").on(table.updatedAt),
    index("bookings_hold_expires_at_idx").on(table.holdExpiresAt),
    index("bookings_terms_accepted_at_idx").on(table.termsAcceptedAt),
    index("bookings_email_verified_at_idx").on(table.emailVerifiedAt),
  ],
);

export const bookingAddons = sqliteTable(
  "booking_addons",
  {
    id: text("id").primaryKey(),
    bookingId: text("booking_id").notNull().references(() => bookings.id, { onDelete: "restrict" }),
    addonId: text("addon_id").notNull().references(() => addons.id, { onDelete: "restrict" }),
    nameSnapshot: text("name_snapshot").notNull(),
    priceSnapshot: integer("price_snapshot").notNull(),
  },
  (table) => [
    index("booking_addons_booking_id_idx").on(table.bookingId),
    index("booking_addons_addon_id_idx").on(table.addonId),
    check("booking_addons_price_nonnegative", sql`${table.priceSnapshot} >= 0`),
  ],
);

export const bookingDocuments = sqliteTable(
  "booking_documents",
  {
    id: text("id").primaryKey(),
    bookingId: text("booking_id").notNull().references(() => bookings.id, { onDelete: "restrict" }),
    type: text("type", { enum: ["aadhaar_front", "aadhaar_back", "licence_front", "licence_back", "selfie"] }).notNull(),
    r2Key: text("r2_key").notNull().unique(),
    mime: text("mime").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    createdAt: utcMillis("created_at"),
    deletedAt: integer("deleted_at"),
  },
  (table) => [
    index("booking_documents_booking_id_idx").on(table.bookingId),
    index("booking_documents_created_at_idx").on(table.createdAt),
    index("booking_documents_deleted_at_idx").on(table.deletedAt),
    check("booking_documents_size_nonnegative", sql`${table.sizeBytes} >= 0`),
  ],
);

export const bookingTech = sqliteTable(
  "booking_tech",
  {
    id: text("id").primaryKey(),
    bookingId: text("booking_id").notNull().unique().references(() => bookings.id, { onDelete: "restrict" }),
    ip: text("ip"),
    gpsLat: real("gps_lat"),
    gpsLng: real("gps_lng"),
    gpsAccuracyM: real("gps_accuracy_m"),
    gpsPermission: text("gps_permission", { enum: ["granted", "denied", "unavailable"] }),
    timezone: text("timezone"),
    browser: text("browser"),
    os: text("os"),
    deviceType: text("device_type"),
    userAgent: text("user_agent"),
    sessionRef: text("session_ref"),
    createdAt: utcMillis("created_at"),
  },
  (table) => [index("booking_tech_created_at_idx").on(table.createdAt)],
);

export const bookingActivity = sqliteTable(
  "booking_activity",
  {
    id: text("id").primaryKey(),
    bookingId: text("booking_id").notNull().references(() => bookings.id, { onDelete: "restrict" }),
    eventType: text("event_type").notNull(),
    actorType: text("actor_type", { enum: ["customer", "admin", "system"] }).notNull(),
    actorId: text("actor_id"),
    ip: text("ip"),
    gpsLat: real("gps_lat"),
    gpsLng: real("gps_lng"),
    gpsAccuracyM: real("gps_accuracy_m"),
    deviceJson: json<JsonValue>("device_json"),
    detailsJson: json<JsonValue>("details_json"),
    createdAt: utcMillis("created_at"),
  },
  (table) => [
    index("booking_activity_booking_id_idx").on(table.bookingId),
    index("booking_activity_actor_id_idx").on(table.actorId),
    index("booking_activity_created_at_idx").on(table.createdAt),
  ],
);

export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey(),
    bookingId: text("booking_id").notNull().references(() => bookings.id, { onDelete: "restrict" }),
    provider: text("provider").notNull(),
    providerOrderId: text("provider_order_id"),
    providerPaymentId: text("provider_payment_id"),
    amount: integer("amount").notNull(),
    status: text("status").notNull(),
    rawEventJson: json<JsonValue>("raw_event_json"),
    createdAt: utcMillis("created_at"),
  },
  (table) => [
    index("payments_booking_id_idx").on(table.bookingId),
    index("payments_created_at_idx").on(table.createdAt),
    check("payments_amount_nonnegative", sql`${table.amount} >= 0`),
  ],
);

export const emailOtps = sqliteTable(
  "email_otps",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    codeHash: text("code_hash").notNull(),
    bookingSessionId: text("booking_session_id").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: integer("expires_at").notNull(),
    verifiedAt: integer("verified_at"),
    createdAt: utcMillis("created_at"),
  },
  (table) => [
    index("email_otps_email_idx").on(table.email),
    index("email_otps_booking_session_idx").on(table.bookingSessionId),
    index("email_otps_expires_at_idx").on(table.expiresAt),
    index("email_otps_verified_at_idx").on(table.verifiedAt),
    index("email_otps_created_at_idx").on(table.createdAt),
  ],
);

export const serviceBlocks = sqliteTable(
  "service_blocks",
  {
    id: text("id").primaryKey(),
    carId: text("car_id").notNull().references(() => cars.id, { onDelete: "restrict" }),
    startAt: integer("start_at").notNull(),
    endAt: integer("end_at").notNull(),
    reason: text("reason").notNull(),
    customerMessage: text("customer_message"),
    status: text("status", { enum: ["scheduled", "active", "ended", "cancelled"] }).notNull().default("scheduled"),
    endedEarlyAt: integer("ended_early_at"),
    createdBy: text("created_by").notNull().references(() => user.id, { onDelete: "restrict" }),
  },
  (table) => [
    check("service_blocks_valid_period", sql`${table.endAt} > ${table.startAt}`),
    index("service_blocks_car_period_idx").on(table.carId, table.startAt, table.endAt),
    index("service_blocks_created_by_idx").on(table.createdBy),
    index("service_blocks_ended_early_idx").on(table.endedEarlyAt),
  ],
);

export const bookingStops = sqliteTable(
  "booking_stops",
  {
    id: text("id").primaryKey(),
    startAt: integer("start_at").notNull(),
    endAt: integer("end_at").notNull(),
    reason: text("reason").notNull(),
    isActive: boolean("is_active"),
    createdBy: text("created_by").notNull().references(() => user.id, { onDelete: "restrict" }),
  },
  (table) => [
    check("booking_stops_valid_period", sql`${table.endAt} > ${table.startAt}`),
    index("booking_stops_period_idx").on(table.startAt, table.endAt),
    index("booking_stops_created_by_idx").on(table.createdBy),
  ],
);

export const reviews = sqliteTable(
  "reviews",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    avatarUrl: text("avatar_url"),
    rating: real("rating").notNull(),
    text: text("text").notNull(),
    reviewDate: integer("review_date").notNull(),
    rentedCar: text("rented_car"),
    googleUrl: text("google_url"),
    screenshotUrl: text("screenshot_url"),
    isEnabled: boolean("is_enabled"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    check("reviews_rating_range", sql`${table.rating} >= 0 AND ${table.rating} <= 5`),
    index("reviews_review_date_idx").on(table.reviewDate),
    index("reviews_enabled_order_idx").on(table.isEnabled, table.sortOrder),
  ],
);

export const reviewSummary = sqliteTable(
  "review_summary",
  {
    id: integer("id").primaryKey().default(1),
    avgRating: real("avg_rating").notNull().default(0),
    reviewCount: integer("review_count").notNull().default(0),
    writeReviewUrl: text("write_review_url"),
    readAllUrl: text("read_all_url"),
    mode: text("mode", { enum: ["manual", "computed"] }).notNull().default("manual"),
  },
  (table) => [
    check("review_summary_singleton_id", sql`${table.id} = 1`),
    check("review_summary_nonnegative", sql`${table.avgRating} >= 0 AND ${table.avgRating} <= 5 AND ${table.reviewCount} >= 0`),
  ],
);

export const handoverPhotos = sqliteTable(
  "handover_photos",
  {
    id: text("id").primaryKey(),
    customerName: text("customer_name").notNull(),
    carName: text("car_name").notNull(),
    customerPhotoUrl: text("customer_photo_url").notNull(),
    carPhotoUrl: text("car_photo_url").notNull(),
    caption: text("caption"),
    permissionConfirmed: boolean("permission_confirmed"),
    isEnabled: boolean("is_enabled"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [index("handover_photos_enabled_order_idx").on(table.isEnabled, table.sortOrder)],
);

export const spots = sqliteTable(
  "spots",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    imageUrl: text("image_url").notNull(),
    description: text("description").notNull(),
    fromLabel: text("from_label").notNull(),
    toLabel: text("to_label").notNull(),
    distanceKm: real("distance_km"),
    mapsUrl: text("maps_url"),
    isEnabled: boolean("is_enabled"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [index("spots_enabled_order_idx").on(table.isEnabled, table.sortOrder)],
);

export const siteSettings = sqliteTable("site_settings", {
  key: text("key").primaryKey(),
  valueJson: json<JsonValue>("value_json").notNull(),
});

export const notificationSettings = sqliteTable(
  "notification_settings",
  {
    id: integer("id").primaryKey().default(1),
    adminEmail: text("admin_email").notNull(),
    pendingEmail: text("pending_email"),
    pendingCodeHash: text("pending_code_hash"),
    verifiedAt: integer("verified_at"),
  },
  (table) => [check("notification_settings_singleton_id", sql`${table.id} = 1`)],
);

export const storageSnapshots = sqliteTable(
  "storage_snapshots",
  {
    id: text("id").primaryKey(),
    service: text("service", { enum: ["r2", "d1", "blob"] }).notNull(),
    usedBytes: integer("used_bytes").notNull(),
    limitBytes: integer("limit_bytes").notNull(),
    objectCount: integer("object_count").notNull(),
    checkedAt: utcMillis("checked_at"),
    warnedAt: integer("warned_at"),
  },
  (table) => [
    index("storage_snapshots_service_checked_idx").on(table.service, table.checkedAt),
    check("storage_snapshots_nonnegative", sql`${table.usedBytes} >= 0 AND ${table.limitBytes} > 0 AND ${table.objectCount} >= 0`),
  ],
);

export const cleanupJobs = sqliteTable(
  "cleanup_jobs",
  {
    id: text("id").primaryKey(),
    option: text("option").notNull(),
    previewJson: json<JsonValue>("preview_json").notNull(),
    status: text("status", { enum: ["previewed", "confirmed", "executed", "cancelled"] }).notNull().default("previewed"),
    createdBy: text("created_by").notNull().references(() => user.id, { onDelete: "restrict" }),
    executedAt: integer("executed_at"),
  },
  (table) => [
    index("cleanup_jobs_created_by_idx").on(table.createdBy),
    index("cleanup_jobs_status_idx").on(table.status),
    index("cleanup_jobs_executed_at_idx").on(table.executedAt),
  ],
);

export const adminAuditLog = sqliteTable(
  "admin_audit_log",
  {
    id: text("id").primaryKey(),
    adminId: text("admin_id").notNull().references(() => user.id, { onDelete: "restrict" }),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    ip: text("ip"),
    detailsJson: json<JsonValue>("details_json"),
    createdAt: utcMillis("created_at"),
  },
  (table) => [
    index("admin_audit_log_admin_created_idx").on(table.adminId, table.createdAt),
    index("admin_audit_log_target_idx").on(table.targetType, table.targetId),
  ],
);

export const authRateLimits = sqliteTable("auth_rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  lastRequest: integer("last_request").notNull(),
});
