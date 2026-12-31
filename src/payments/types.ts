import type { paymentProviders } from "@/db/schema";

export type ProviderRow = typeof paymentProviders.$inferSelect;
export type ProviderCode = "cod" | "bank_transfer" | "telebirr" | "cbe_birr";

/**
 * How far a provider really is. Shown as-is in the admin area.
 *  not_implemented – no working code; can never be enabled
 *  needs_setup     – code exists, credentials or accounts are missing
 *  implemented     – configured, but no real sandbox payment has been recorded
 *  sandbox_tested  – an admin recorded a real sandbox transaction
 *  production_ready – sandbox-tested and running on live credentials (or needs no gateway)
 */
export type Readiness = "not_implemented" | "needs_setup" | "implemented" | "sandbox_tested" | "production_ready";

export type VerifyResult =
  | { state: "paid"; providerRef: string; amount: string; currency: string }
  | { state: "pending" }
  | { state: "failed" };

export interface PaymentProvider {
  code: ProviderCode;
  /** redirect: customer leaves to pay · manual: staff confirm money arrived · on_delivery: cash */
  kind: "redirect" | "manual" | "on_delivery";
  mode(): "live" | "sandbox";
  readiness(row: ProviderRow): Readiness;
  /** redirect providers: create the payment remotely and return where to send the customer. */
  start?(p: { reference: string; amount: string; currency: string; title: string; returnUrl: string; notifyUrl: string }): Promise<{ url: string }>;
  /** redirect providers: ask the gateway, server to server, what happened. */
  verify?(reference: string): Promise<VerifyResult>;
  /** Authenticate a callback and extract our reference. null = reject. */
  parseCallback?(rawBody: string): { reference: string } | null;
}
