import type { ProviderCode, ProviderKind, Readiness } from "@kidora/shared";
import type { paymentProviders } from "../db/schema.js";

export type ProviderRow = typeof paymentProviders.$inferSelect;

export type VerifyResult =
  | { state: "paid"; providerRef: string; amount: string; currency: string }
  | { state: "pending" }
  | { state: "failed" };

export interface PaymentProvider {
  code: ProviderCode;
  kind: ProviderKind;
  mode(): "live" | "sandbox";
  readiness(row: ProviderRow): Readiness;
  /** redirect providers: create the payment remotely and return where to send the customer. */
  start?(p: { reference: string; amount: string; currency: string; title: string; returnUrl: string; notifyUrl: string }): Promise<{ url: string }>;
  /** redirect providers: ask the gateway, server to server, what happened. */
  verify?(reference: string): Promise<VerifyResult>;
  /** Authenticate a callback and extract our reference. null = reject. */
  parseCallback?(rawBody: string): { reference: string } | null;
}
