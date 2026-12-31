import { sql } from "drizzle-orm";
import {
  bigint, boolean, check, customType, index, integer, jsonb, pgTable, primaryKey,
  text, timestamp, uniqueIndex, uuid, type AnyPgColumn,
} from "drizzle-orm/pg-core";

/**
 * Conventions that keep the platform open to other countries:
 *  - Money is an integer in the currency's minor unit, always next to a currency code.
 *  - Display text that admins own is a `Translations` map, so a new language is data.
 *  - Countries, currencies, locations and payment providers are rows, not enums.
 */
export type Translations = { en: string; am?: string } & Record<string, string | undefined>;

const id = () => uuid("id").primaryKey().defaultRandom();
const ts = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => ts("created_at").notNull().defaultNow();
const money = (name: string) => bigint(name, { mode: "number" });
const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({ dataType: () => "bytea" });

// ---------------------------------------------------------------- reference data
export const currencies = pgTable("currencies", {
  code: text("code").primaryKey(), // ISO 4217
  minorUnit: integer("minor_unit").notNull().default(2),
  name: jsonb("name").$type<Translations>().notNull(),
  active: boolean("active").notNull().default(true),
});

export const countries = pgTable("countries", {
  code: text("code").primaryKey(), // ISO 3166-1 alpha-2
  name: jsonb("name").$type<Translations>().notNull(),
  dialCode: text("dial_code").notNull(),
  defaultCurrency: text("default_currency").notNull().references(() => currencies.code),
  active: boolean("active").notNull().default(true),
});

/** Tree: region → city / sub-city / zone. Any depth, any country. */
export const locations = pgTable("locations", {
  id: id(),
  countryCode: text("country_code").notNull().references(() => countries.code),
  parentId: uuid("parent_id").references((): AnyPgColumn => locations.id),
  kind: text("kind").notNull(), // region | subcity | city
  slug: text("slug").notNull().unique(),
  name: jsonb("name").$type<Translations>().notNull(),
  sort: integer("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
}, (t) => [index("locations_parent_idx").on(t.parentId)]);

/** A location without its own rate inherits the nearest ancestor's. */
export const deliveryRates = pgTable("delivery_rates", {
  locationId: uuid("location_id").notNull().references(() => locations.id, { onDelete: "cascade" }),
  currency: text("currency").notNull().references(() => currencies.code),
  baseFee: money("base_fee").notNull(),
  extraParcelFee: money("extra_parcel_fee").notNull().default(0),
  freeOver: money("free_over"),
  etaMinDays: integer("eta_min_days").notNull(),
  etaMaxDays: integer("eta_max_days").notNull(),
  codEnabled: boolean("cod_enabled").notNull().default(true),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.locationId, t.currency] }),
  check("delivery_rates_sane", sql`${t.baseFee} >= 0 and ${t.extraParcelFee} >= 0 and ${t.etaMaxDays} >= ${t.etaMinDays}`),
]);

export const categories = pgTable("categories", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: jsonb("name").$type<Translations>().notNull(),
  sort: integer("sort").notNull().default(0),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

// ---------------------------------------------------------------- people
export const users = pgTable("users", {
  id: id(),
  phone: text("phone").notNull().unique(), // E.164
  phoneVerifiedAt: ts("phone_verified_at"), // stays null until an SMS provider is connected
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").$type<"customer" | "admin">().notNull().default("customer"),
  locale: text("locale").notNull().default("am"),
  createdAt: createdAt(),
});

export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: ts("expires_at").notNull(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: ts("reset_at").notNull(),
});

/** Small images (covers, IDs, receipts) live in Postgres so the app has no storage dependency. */
export const files = pgTable("files", {
  id: id(),
  ownerId: uuid("owner_id").references(() => users.id),
  visibility: text("visibility").$type<"public" | "admin">().notNull(),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
  createdAt: createdAt(),
});

// ---------------------------------------------------------------- sellers
export const SELLER_TYPES = ["bookstore", "individual", "publisher", "author"] as const;
export type SellerType = (typeof SELLER_TYPES)[number];
export const SELLER_STATUSES = ["pending", "approved", "rejected", "suspended"] as const;
export type SellerStatus = (typeof SELLER_STATUSES)[number];
export type PayoutAccount = { method: "bank" | "telebirr" | "cbe_birr"; bankName?: string; accountName: string; accountNumber: string };

export const sellers = pgTable("sellers", {
  id: id(),
  userId: uuid("user_id").notNull().unique().references(() => users.id),
  type: text("type").$type<SellerType>().notNull(),
  status: text("status").$type<SellerStatus>().notNull().default("pending"),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  bio: text("bio").notNull().default(""),
  countryCode: text("country_code").notNull().references(() => countries.code),
  locationId: uuid("location_id").references(() => locations.id),
  licenseNumber: text("license_number"), // trade licence / TIN; required for bookstores and publishers
  documentFileId: uuid("document_file_id").references(() => files.id),
  payoutAccount: jsonb("payout_account").$type<PayoutAccount>().notNull(),
  createdAt: createdAt(),
}, (t) => [index("sellers_status_idx").on(t.status)]);

// ---------------------------------------------------------------- catalogue
export const CONDITIONS = ["new", "used", "rare"] as const;
export type Condition = (typeof CONDITIONS)[number];
export const LISTING_STATUSES = ["pending", "approved", "rejected", "archived"] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const listings = pgTable("listings", {
  id: id(),
  slug: text("slug").notNull().unique(),
  sellerId: uuid("seller_id").notNull().references(() => sellers.id),
  categoryId: uuid("category_id").notNull().references(() => categories.id),
  status: text("status").$type<ListingStatus>().notNull().default("pending"),
  title: text("title").notNull(), // in the book's own language/script
  titleAlt: text("title_alt"), // transliteration or translation, helps search
  author: text("author").notNull(),
  authorAlt: text("author_alt"),
  language: text("language").notNull(), // ISO 639
  condition: text("condition").$type<Condition>().notNull(),
  conditionNote: text("condition_note"),
  description: text("description").notNull().default(""),
  isbn: text("isbn"),
  publishedYear: integer("published_year"),
  pages: integer("pages"),
  price: money("price").notNull(),
  currency: text("currency").notNull().references(() => currencies.code),
  stock: integer("stock").notNull().default(1),
  searchText: text("search_text").notNull(), // see lib/search.ts
  coverFileId: uuid("cover_file_id").references(() => files.id),
  reviewNote: text("review_note"),
  createdAt: createdAt(),
}, (t) => [
  index("listings_browse_idx").on(t.status, t.language, t.condition, t.categoryId),
  index("listings_price_idx").on(t.status, t.currency, t.price),
  index("listings_seller_idx").on(t.sellerId),
  check("listings_price_positive", sql`${t.price} > 0`),
  check("listings_stock_nonneg", sql`${t.stock} >= 0`),
]);

// ---------------------------------------------------------------- commission
export const COMMISSION_SCOPES = ["global", "seller_type", "category", "seller"] as const;
export type CommissionScope = (typeof COMMISSION_SCOPES)[number];

export const commissionRules = pgTable("commission_rules", {
  id: id(),
  scope: text("scope").$type<CommissionScope>().notNull(),
  target: text("target"), // seller type, category id or seller id; null when global
  percentBps: integer("percent_bps").notNull(), // 1000 = 10%
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("commission_scope_target_uq").on(t.scope, sql`coalesce(${t.target}, '')`),
  check("commission_bps_range", sql`${t.percentBps} between 0 and 10000`),
]);

// ---------------------------------------------------------------- orders
export type OrderStatus = "pending_payment" | "confirmed" | "completed" | "cancelled";
export type PaymentState = "unpaid" | "in_review" | "paid" | "refund_due" | "refunded";
export type ShipmentStatus = "pending" | "confirmed" | "shipped" | "delivered" | "cancelled";

export const orders = pgTable("orders", {
  id: id(),
  code: text("code").notNull().unique(),
  accessToken: text("access_token").notNull(), // lets guests open their order
  idempotencyKey: text("idempotency_key").notNull().unique(), // a retried tap on a bad connection is one order
  userId: uuid("user_id").references(() => users.id),
  status: text("status").$type<OrderStatus>().notNull(),
  paymentState: text("payment_state").$type<PaymentState>().notNull().default("unpaid"),
  paymentProvider: text("payment_provider").notNull(),
  currency: text("currency").notNull().references(() => currencies.code),
  itemsTotal: money("items_total").notNull(),
  deliveryFee: money("delivery_fee").notNull(),
  total: money("total").notNull(),
  recipientName: text("recipient_name").notNull(),
  recipientPhone: text("recipient_phone").notNull(),
  locationId: uuid("location_id").notNull().references(() => locations.id),
  locationLabel: jsonb("location_label").$type<Translations>().notNull(),
  addressLine: text("address_line").notNull(),
  landmark: text("landmark"),
  etaMinDays: integer("eta_min_days").notNull(),
  etaMaxDays: integer("eta_max_days").notNull(),
  locale: text("locale").notNull(),
  expiresAt: ts("expires_at"), // unpaid prepaid orders release their stock at this time
  createdAt: createdAt(),
}, (t) => [
  index("orders_user_idx").on(t.userId),
  index("orders_expiry_idx").on(t.status, t.expiresAt),
  check("orders_total_adds_up", sql`${t.total} = ${t.itemsTotal} + ${t.deliveryFee}`),
]);

/** One parcel per seller in an order. */
export const shipments = pgTable("shipments", {
  id: id(),
  orderId: uuid("order_id").notNull().references(() => orders.id),
  sellerId: uuid("seller_id").notNull().references(() => sellers.id),
  status: text("status").$type<ShipmentStatus>().notNull().default("pending"),
  itemsTotal: money("items_total").notNull(),
  commissionTotal: money("commission_total").notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("shipments_order_seller_uq").on(t.orderId, t.sellerId), index("shipments_seller_idx").on(t.sellerId, t.status)]);

/** Title, price and commission are frozen at purchase time. */
export const orderItems = pgTable("order_items", {
  id: id(),
  shipmentId: uuid("shipment_id").notNull().references(() => shipments.id),
  listingId: uuid("listing_id").notNull().references(() => listings.id),
  title: text("title").notNull(),
  quantity: integer("quantity").notNull(),
  unitPrice: money("unit_price").notNull(),
  commissionBps: integer("commission_bps").notNull(),
  commission: money("commission").notNull(),
}, (t) => [index("order_items_shipment_idx").on(t.shipmentId), check("order_items_qty", sql`${t.quantity} > 0`)]);

export const orderEvents = pgTable("order_events", {
  id: id(),
  orderId: uuid("order_id").notNull().references(() => orders.id),
  kind: text("kind").notNull(),
  note: text("note"),
  actorId: uuid("actor_id").references(() => users.id),
  createdAt: createdAt(),
}, (t) => [index("order_events_order_idx").on(t.orderId)]);

// ---------------------------------------------------------------- payments
export type ProviderConfig = {
  bankAccounts?: { bank: string; accountName: string; accountNumber: string }[];
  /** Transaction id of a real sandbox payment, recorded by an admin. Never set by code. */
  sandboxEvidence?: string;
  sandboxTestedAt?: string;
};

export const paymentProviders = pgTable("payment_providers", {
  code: text("code").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  countries: text("countries").array().notNull(),
  currencies: text("currencies").array().notNull(),
  sort: integer("sort").notNull().default(0),
  config: jsonb("config").$type<ProviderConfig>().notNull().default({}), // never secrets
});

export type PaymentStatus = "pending" | "in_review" | "succeeded" | "failed";
export const payments = pgTable("payments", {
  id: id(),
  orderId: uuid("order_id").notNull().references(() => orders.id),
  provider: text("provider").notNull().references(() => paymentProviders.code),
  mode: text("mode").$type<"live" | "sandbox">().notNull().default("live"),
  reference: text("reference").notNull().unique(), // our id at the provider, [A-Za-z0-9]
  status: text("status").$type<PaymentStatus>().notNull().default("pending"),
  amount: money("amount").notNull(),
  currency: text("currency").notNull(),
  providerRef: text("provider_ref"), // their transaction id, or the customer's bank reference
  receiptFileId: uuid("receipt_file_id").references(() => files.id),
  createdAt: createdAt(),
  settledAt: ts("settled_at"),
}, (t) => [
  index("payments_order_idx").on(t.orderId),
  // One bank/telebirr transaction can settle only one payment.
  uniqueIndex("payments_provider_ref_uq").on(t.provider, t.providerRef).where(sql`${t.status} = 'succeeded'`),
]);

/** Append-only record of every callback whose signature checked out. */
export const paymentEvents = pgTable("payment_events", {
  id: id(),
  provider: text("provider").notNull(),
  reference: text("reference"),
  payload: jsonb("payload").notNull(),
  createdAt: createdAt(),
});

// ---------------------------------------------------------------- seller money
/** Append-only. Balance is always sum(amount); nothing is ever updated in place. */
export const ledgerEntries = pgTable("ledger_entries", {
  id: id(),
  sellerId: uuid("seller_id").notNull().references(() => sellers.id),
  kind: text("kind").$type<"sale" | "commission" | "payout" | "payout_reversal">().notNull(),
  amount: money("amount").notNull(), // signed
  currency: text("currency").notNull().references(() => currencies.code),
  shipmentId: uuid("shipment_id").references(() => shipments.id),
  payoutId: uuid("payout_id").references((): AnyPgColumn => payouts.id),
  availableAt: ts("available_at").notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [
  index("ledger_seller_idx").on(t.sellerId, t.currency),
  uniqueIndex("ledger_shipment_kind_uq").on(t.shipmentId, t.kind), // a parcel is credited once
  uniqueIndex("ledger_payout_kind_uq").on(t.payoutId, t.kind),
]);

export type PayoutStatus = "requested" | "approved" | "paid" | "rejected";
export const payouts = pgTable("payouts", {
  id: id(),
  sellerId: uuid("seller_id").notNull().references(() => sellers.id),
  amount: money("amount").notNull(),
  currency: text("currency").notNull().references(() => currencies.code),
  status: text("status").$type<PayoutStatus>().notNull().default("requested"),
  account: jsonb("account").$type<PayoutAccount>().notNull(), // snapshot
  reference: text("reference"),
  note: text("note"),
  createdAt: createdAt(),
  settledAt: ts("settled_at"),
}, (t) => [index("payouts_status_idx").on(t.status), check("payouts_positive", sql`${t.amount} > 0`)]);

export const auditLog = pgTable("audit_log", {
  id: id(),
  actorId: uuid("actor_id").references(() => users.id),
  action: text("action").notNull(),
  subject: text("subject").notNull(),
  detail: jsonb("detail"),
  createdAt: createdAt(),
}, (t) => [index("audit_subject_idx").on(t.subject)]);
