/** Words both the API and the website use. The database schema imports them from here. */
export type Translations = { en: string; am?: string } & Record<string, string | undefined>;

export const SELLER_TYPES = ["bookstore", "individual", "publisher", "author"] as const;
export type SellerType = (typeof SELLER_TYPES)[number];
export const SELLER_STATUSES = ["pending", "approved", "rejected", "suspended"] as const;
export type SellerStatus = (typeof SELLER_STATUSES)[number];
export const CONDITIONS = ["new", "used", "rare"] as const;
export type Condition = (typeof CONDITIONS)[number];
export type ListingStatus = "pending" | "approved" | "rejected" | "archived";
export const COMMISSION_SCOPES = ["global", "seller_type", "category", "seller"] as const;
export type CommissionScope = (typeof COMMISSION_SCOPES)[number];

export type OrderStatus = "pending_payment" | "confirmed" | "completed" | "cancelled";
export type PaymentState = "unpaid" | "in_review" | "paid" | "refund_due" | "refunded";
export type ShipmentStatus = "pending" | "confirmed" | "shipped" | "delivered" | "cancelled";
export type PaymentStatus = "pending" | "in_review" | "succeeded" | "failed";
export type PayoutStatus = "requested" | "approved" | "paid" | "rejected";
export type PayoutAccount = { method: "bank" | "telebirr" | "cbe_birr"; bankName?: string; accountName: string; accountNumber: string };

export type ProviderCode = "cod" | "bank_transfer" | "telebirr" | "cbe_birr";
/** redirect: customer leaves to pay · manual: staff confirm money arrived · on_delivery: cash */
export type ProviderKind = "redirect" | "manual" | "on_delivery";
/**
 * How far a payment method really is. Shown as-is in the admin area.
 *  not_implemented – no working code; can never be enabled
 *  needs_setup     – code exists, credentials or accounts are missing
 *  implemented     – configured, but no real sandbox payment has been recorded
 *  sandbox_tested  – an admin recorded a real sandbox transaction
 *  production_ready – sandbox-tested and running on live credentials (or needs no gateway)
 */
export type Readiness = "not_implemented" | "needs_setup" | "implemented" | "sandbox_tested" | "production_ready";
export type BankAccount = { bank: string; accountName: string; accountNumber: string };

export const SORTS = ["newest", "bestselling", "rating", "price_asc", "price_desc"] as const;
export type Sort = (typeof SORTS)[number];
export type Filters = {
  q: string; languages: string[]; conditions: Condition[]; category: string; min: number | null; max: number | null; rating: number | null; sort: Sort; page: number;
};
