/** What the API sends. Dates are ISO strings; money is integer minor units beside a currency code. */
import type { Quote } from "./delivery-math.js";
import type {
  BankAccount, CommissionScope, Condition, Filters, ListingStatus, OrderStatus, PaymentState, PayoutAccount, PayoutStatus, ProviderCode, ProviderKind,
  Readiness, SellerStatus, SellerType, ShipmentStatus, Translations,
} from "./domain.js";

export type { Quote };
export type ApiError = { error: string };
export type Category = { id: string; slug: string; name: Translations };
export type LocationNode = { id: string; parentId: string | null; name: Translations };
export type Rate = {
  locationId: string; baseFee: number; extraParcelFee: number; freeOver: number | null; etaMinDays: number; etaMaxDays: number; codEnabled: boolean;
};
export type DeliveryData = { nodes: LocationNode[]; rates: Rate[] };

export type Me = {
  id: string; name: string; phone: string; role: "customer" | "admin";
  seller: { id: string; slug: string; name: string; type: SellerType; status: SellerStatus } | null;
  saved: string[];
};
export type SessionGrant = { token: string; expiresAt: string };

export type BookCardData = {
  id: string; slug: string; title: string; titleAlt: string | null; author: string; authorAlt: string | null; language: string; condition: Condition;
  price: number; currency: string; stock: number; coverFileId: string | null; sellerId: string; sellerName: string; ratingSum: number; ratingCount: number;
};
export type HomeData = {
  latest: BookCardData[]; best: BookCardData[]; topRated: BookCardData[]; rare: BookCardData[]; under: BookCardData[]; underPrice: number;
  languages: { language: string; count: number; books: BookCardData[] }[];
  commissionBps: number;
};
export type BrowseData = {
  filters: Filters; books: BookCardData[]; total: number; pageSize: number; prices: number[];
  facets: { langs: { code: string; n: number }[]; lo: number; hi: number };
};
export type Suggestion = Pick<BookCardData, "id" | "slug" | "title" | "titleAlt" | "author" | "language" | "price" | "currency" | "coverFileId">;
export type Review = { id: string; rating: number; body: string; name: string; createdAt: string; mine: boolean };
export type BookData = {
  book: BookCardData & { description: string; conditionNote: string | null; isbn: string | null; publishedYear: number | null; pages: number | null };
  category: Category;
  seller: { slug: string; name: string; type: SellerType };
  reviews: Review[];
  /** How many reviews gave 1, 2, 3, 4 and 5 stars. */
  stars: [number, number, number, number, number];
  /** Only people who received the book may review it. */
  canReview: boolean;
  alsoBought: BookCardData[]; related: BookCardData[];
};
export type ShopData = { slug: string; name: string; bio: string; type: SellerType; books: BookCardData[] };

export type Offer = { code: ProviderCode; kind: ProviderKind; available: boolean };
export type CheckoutData = { offers: Offer[]; last: { locationId: string; addressLine: string; landmark: string | null } | null };
export type PlaceOrderBody = {
  idempotencyKey: string; lines: { listingId: string; quantity: number }[]; recipientName: string; phone: string; locationId: string;
  addressLine: string; landmark: string; provider: string; expectedTotal: number; locale: "am" | "en";
};
/** `payUrl`: send the customer here to pay. `gatewayDown`: the order is saved, but the gateway did not answer. */
export type PlacedOrder = { code: string; token: string; payUrl: string | null; gatewayDown: boolean };
export type OrderSummary = { id: string; code: string; status: OrderStatus; total: number; currency: string; createdAt: string };
export type OrderData = OrderSummary & {
  token: string; paymentState: PaymentState; paymentProvider: ProviderCode; itemsTotal: number; deliveryFee: number;
  recipientName: string; recipientPhone: string; locationLabel: Translations; addressLine: string; landmark: string | null;
  etaMinDays: number; etaMaxDays: number; expiresAt: string | null; attempts: number; accounts: BankAccount[]; canCancel: boolean;
  parcels: { id: string; status: ShipmentStatus; seller: string; items: { id: string; title: string; quantity: number; unitPrice: number; slug: string }[] }[];
  events: { id: string; kind: string; note: string | null; createdAt: string }[];
};

export type SellData = {
  commissionBps: number; reason: string | null;
  seller: { type: SellerType; name: string; bio: string; licenseNumber: string | null; status: SellerStatus } | null;
};
export type Payout = { id: string; amount: number; currency: string; status: PayoutStatus; account: PayoutAccount; reference: string | null; note: string | null; createdAt: string };
export type SellerMoney = { available: number; pending: number; earned: number; payoutHoldDays: number; minPayout: number; payouts: Payout[] };
export type SellerBook = {
  id: string; title: string; author: string; language: string; coverFileId: string | null; price: number; stock: number; status: ListingStatus; reviewNote: string | null;
};
export type SellerParcel = {
  id: string; status: ShipmentStatus; net: number; items: { id: string; title: string; quantity: number }[];
  order: { code: string; status: OrderStatus; currency: string; createdAt: string; locationLabel: Translations };
};

export type AdminOverview = { sellers: number; listings: number; transfers: number; payouts: number; refunds: number; orders: number; sales: number; commission: number };
export type AdminSeller = {
  id: string; name: string; type: SellerType; status: SellerStatus; bio: string; licenseNumber: string | null; documentFileId: string | null;
  payoutAccount: PayoutAccount; createdAt: string; phone: string; phoneVerified: boolean;
};
export type AdminListing = {
  id: string; title: string; titleAlt: string | null; author: string; language: string; condition: Condition; conditionNote: string | null; description: string;
  isbn: string | null; price: number; currency: string; stock: number; coverFileId: string | null; seller: string;
};
export type AdminOrder = OrderSummary & {
  paymentState: PaymentState; paymentProvider: ProviderCode; recipientName: string; recipientPhone: string; addressLine: string; landmark: string | null; locationLabel: Translations;
  parcels: { id: string; status: ShipmentStatus; seller: string }[];
  review: { id: string; reference: string | null; amount: number; currency: string; receiptFileId: string | null } | null;
};
export type AdminPayout = Payout & { seller: string };
export type AdminCommissions = {
  rules: { id: string; scope: CommissionScope; target: string | null; percentBps: number }[]; categories: Category[]; sellers: { id: string; name: string }[];
};
export type AdminProvider = { code: ProviderCode; kind: ProviderKind; enabled: boolean; readiness: Readiness; accounts: BankAccount[]; sandboxEvidence: string | null };
export type PlatformSettings = { payoutHoldDays: number; minPayout: number; unpaidExpiryHours: number };
