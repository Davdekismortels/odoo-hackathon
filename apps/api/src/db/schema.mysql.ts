import {
  mysqlTable,
  varchar,
  text,
  int,
  bigint,
  double,
  boolean,
  datetime,
  mysqlEnum,
  uniqueIndex,
  index,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

// ==================== AUTH TABLES ====================

export const users = mysqlTable(
  "users",
  {
    id: varchar("id", { length: 36 }).primaryKey().$defaultFn(() => crypto.randomUUID()),
    email: varchar("email", { length: 254 }).notNull().unique(),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    fullName: varchar("full_name", { length: 120 }).notNull(),
    avatarUrl: text("avatar_url"),
    language: varchar("language", { length: 10 }).default("en"),
    role: mysqlEnum("role", ["user", "admin"]).default("user"),
    createdAt: datetime("created_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
    updatedAt: datetime("updated_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
    deletedAt: datetime("deleted_at", { mode: "string" }),
  },
  (table) => ({
    emailIdx: index("idx_users_email_deleted").on(table.email, table.deletedAt),
  })
);

export const sessions = mysqlTable(
  "sessions",
  {
    id: varchar("id", { length: 36 }).primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    refreshTokenHash: varchar("refresh_token_hash", { length: 128 }).notNull(),
    userAgent: varchar("user_agent", { length: 512 }),
    ipAddress: varchar("ip_address", { length: 64 }),
    expiresAt: datetime("expires_at", { mode: "string" }).notNull(),
    revoked: boolean("revoked").default(false),
    createdAt: datetime("created_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    userIdx: index("idx_sessions_user_revoked").on(table.userId, table.revoked, table.expiresAt),
  })
);

export const passwordResetTokens = mysqlTable(
  "password_reset_tokens",
  {
    id: varchar("id", { length: 36 }).primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    expiresAt: datetime("expires_at", { mode: "string" }).notNull(),
    usedAt: datetime("used_at", { mode: "string" }),
    createdAt: datetime("created_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    userIdx: index("idx_prt_user").on(table.userId),
    tokenHashIdx: uniqueIndex("uq_prt_token_hash").on(table.tokenHash),
  })
);

export const auditLogs = mysqlTable(
  "audit_logs",
  {
    id: int("id").primaryKey().autoincrement(),
    userId: varchar("user_id", { length: 36 }).references(() => users.id),
    action: varchar("action", { length: 100 }).notNull(),
    entityType: varchar("entity_type", { length: 64 }),
    entityId: varchar("entity_id", { length: 64 }),
    metadata: text("metadata"),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: datetime("created_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    userIdx: index("idx_audit_user_created").on(table.userId, table.createdAt),
    createdIdx: index("idx_audit_created").on(table.createdAt),
  })
);

// ==================== APPLICATION TABLES ====================

export const countries = mysqlTable("countries", {
  code: varchar("code", { length: 2 }).primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  currencyCode: varchar("currency_code", { length: 3 }).notNull(),
  currencySymbol: varchar("currency_symbol", { length: 8 }),
  flagEmoji: varchar("flag_emoji", { length: 16 }),
  region: varchar("region", { length: 64 }),
  costIndex: double("cost_index"),
});

export const cities = mysqlTable(
  "cities",
  {
    id: varchar("id", { length: 36 }).primaryKey().$defaultFn(() => crypto.randomUUID()),
    name: varchar("name", { length: 120 }).notNull(),
    countryCode: varchar("country_code", { length: 2 }).references(() => countries.code),
    latitude: double("latitude").notNull(),
    longitude: double("longitude").notNull(),
    osmId: bigint("osm_id", { mode: "number" }),
    population: int("population"),
    popularity: int("popularity").default(0),
    costIndex: double("cost_index"),
    description: text("description"),
    imageUrl: text("image_url"),
    createdAt: datetime("created_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    countryIdx: index("idx_cities_country").on(table.countryCode),
    nameIdx: index("idx_cities_name_pop").on(table.name, table.popularity),
  })
);

export const activities = mysqlTable(
  "activities",
  {
    id: varchar("id", { length: 36 }).primaryKey().$defaultFn(() => crypto.randomUUID()),
    cityId: varchar("city_id", { length: 36 }).references(() => cities.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 180 }).notNull(),
    category: mysqlEnum("category", [
      "sightseeing",
      "food",
      "adventure",
      "culture",
      "nightlife",
      "shopping",
      "nature",
      "other",
    ]).notNull(),
    description: text("description"),
    estimatedCost: double("estimated_cost").default(0),
    durationMin: int("duration_min").default(60),
    latitude: double("latitude"),
    longitude: double("longitude"),
    osmId: bigint("osm_id", { mode: "number" }),
    imageUrl: text("image_url"),
    source: mysqlEnum("source", ["osm", "user", "seed"]).default("seed"),
    createdBy: varchar("created_by", { length: 36 }).references(() => users.id),
    createdAt: datetime("created_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    cityIdx: index("idx_activities_city_cat").on(table.cityId, table.category),
    categoryIdx: index("idx_activities_category").on(table.category),
  })
);

export const trips = mysqlTable(
  "trips",
  {
    id: varchar("id", { length: 36 }).primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 150 }).notNull(),
    description: text("description"),
    startDate: varchar("start_date", { length: 10 }).notNull(),
    endDate: varchar("end_date", { length: 10 }).notNull(),
    coverImageUrl: text("cover_image_url"),
    budgetLimit: double("budget_limit"),
    currencyCode: varchar("currency_code", { length: 3 }).default("USD"),
    isPublic: boolean("is_public").default(false),
    status: mysqlEnum("status", ["planning", "booked", "completed", "archived"]).default("planning"),
    createdAt: datetime("created_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
    updatedAt: datetime("updated_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
    deletedAt: datetime("deleted_at", { mode: "string" }),
  },
  (table) => ({
    userIdx: index("idx_trips_user_deleted").on(table.userId, table.deletedAt),
    publicIdx: index("idx_trips_public").on(table.isPublic),
  })
);

export const stops = mysqlTable(
  "stops",
  {
    id: varchar("id", { length: 36 }).primaryKey().$defaultFn(() => crypto.randomUUID()),
    tripId: varchar("trip_id", { length: 36 })
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    cityId: varchar("city_id", { length: 36 })
      .notNull()
      .references(() => cities.id),
    arrivalDate: varchar("arrival_date", { length: 10 }).notNull(),
    departureDate: varchar("departure_date", { length: 10 }).notNull(),
    orderIndex: int("order_index").notNull(),
    accommodation: varchar("accommodation", { length: 200 }),
    accommodationCost: double("accommodation_cost").default(0),
    transportCost: double("transport_cost").default(0),
    mealCostPerDay: double("meal_cost_per_day").default(0),
    notes: text("notes"),
    createdAt: datetime("created_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    tripOrderIdx: index("idx_stops_trip_order").on(table.tripId, table.orderIndex),
  })
);

export const stopActivities = mysqlTable(
  "stop_activities",
  {
    id: varchar("id", { length: 36 }).primaryKey().$defaultFn(() => crypto.randomUUID()),
    stopId: varchar("stop_id", { length: 36 })
      .notNull()
      .references(() => stops.id, { onDelete: "cascade" }),
    activityId: varchar("activity_id", { length: 36 })
      .notNull()
      .references(() => activities.id),
    scheduledDate: varchar("scheduled_date", { length: 10 }),
    scheduledTime: varchar("scheduled_time", { length: 16 }),
    customCost: double("custom_cost"),
    notes: text("notes"),
    orderIndex: int("order_index").default(0),
  },
  (table) => ({
    stopIdx: index("idx_stop_act_stop_order").on(table.stopId, table.orderIndex),
  })
);

export const budgetEntries = mysqlTable(
  "budget_entries",
  {
    id: varchar("id", { length: 36 }).primaryKey().$defaultFn(() => crypto.randomUUID()),
    tripId: varchar("trip_id", { length: 36 })
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    stopId: varchar("stop_id", { length: 36 }).references(() => stops.id, { onDelete: "cascade" }),
    category: mysqlEnum("category", ["transport", "stay", "meals", "activity", "shopping", "misc"]).notNull(),
    amount: double("amount").notNull(),
    currencyCode: varchar("currency_code", { length: 3 }).default("USD"),
    description: varchar("description", { length: 255 }),
    entryDate: varchar("entry_date", { length: 10 }),
    createdAt: datetime("created_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    tripIdx: index("idx_budget_trip_cat").on(table.tripId, table.category),
  })
);

export const packingItems = mysqlTable(
  "packing_items",
  {
    id: varchar("id", { length: 36 }).primaryKey().$defaultFn(() => crypto.randomUUID()),
    tripId: varchar("trip_id", { length: 36 })
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    category: mysqlEnum("category", [
      "clothing",
      "documents",
      "electronics",
      "toiletries",
      "medication",
      "misc",
    ]).default("misc"),
    isPacked: boolean("is_packed").default(false),
    quantity: int("quantity").default(1),
    createdAt: datetime("created_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    tripIdx: index("idx_packing_trip_packed").on(table.tripId, table.isPacked),
  })
);

export const tripNotes = mysqlTable(
  "trip_notes",
  {
    id: varchar("id", { length: 36 }).primaryKey().$defaultFn(() => crypto.randomUUID()),
    tripId: varchar("trip_id", { length: 36 })
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    stopId: varchar("stop_id", { length: 36 }).references(() => stops.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 150 }),
    body: text("body").notNull(),
    createdAt: datetime("created_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
    updatedAt: datetime("updated_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    tripIdx: index("idx_notes_trip").on(table.tripId),
  })
);

export const publicItineraries = mysqlTable(
  "public_itineraries",
  {
    id: varchar("id", { length: 36 }).primaryKey().$defaultFn(() => crypto.randomUUID()),
    tripId: varchar("trip_id", { length: 36 })
      .notNull()
      .unique()
      .references(() => trips.id, { onDelete: "cascade" }),
    slug: varchar("slug", { length: 100 }).notNull().unique(),
    viewCount: int("view_count").default(0),
    cloneCount: int("clone_count").default(0),
    publishedAt: datetime("published_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    slugIdx: index("idx_public_slug").on(table.slug),
  })
);

export const savedDestinations = mysqlTable(
  "saved_destinations",
  {
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    cityId: varchar("city_id", { length: 36 })
      .notNull()
      .references(() => cities.id, { onDelete: "cascade" }),
    savedAt: datetime("saved_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    pkIdx: uniqueIndex("pk_saved_dest").on(table.userId, table.cityId),
  })
);

export const tripClones = mysqlTable("trip_clones", {
  id: varchar("id", { length: 36 }).primaryKey().$defaultFn(() => crypto.randomUUID()),
  sourceTripId: varchar("source_trip_id", { length: 36 })
    .notNull()
    .references(() => trips.id),
  clonedTripId: varchar("cloned_trip_id", { length: 36 })
    .notNull()
    .references(() => trips.id),
  clonedBy: varchar("cloned_by", { length: 36 })
    .notNull()
    .references(() => users.id),
  clonedAt: datetime("cloned_at", { mode: "string" }).default(sql`CURRENT_TIMESTAMP`),
});
