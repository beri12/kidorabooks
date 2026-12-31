import { eq } from "drizzle-orm";
import { paymentProviders } from "@/db/schema";
import type { Executor } from "@/db";
import { telebirr } from "./telebirr";
import type { PaymentProvider, ProviderCode, ProviderRow } from "./types";

const cod: PaymentProvider = {
  code: "cod", kind: "on_delivery", mode: () => "live", readiness: () => "production_ready",
};

const bankTransfer: PaymentProvider = {
  code: "bank_transfer", kind: "manual", mode: () => "live",
  readiness: (row) => (row.config.bankAccounts?.length ? "production_ready" : "needs_setup"),
};

/**
 * CBE does not publish a CBE Birr merchant API. The spec comes with a merchant agreement,
 * so there is nothing truthful to code against yet. This entry reserves the slot.
 */
const cbeBirr: PaymentProvider = {
  code: "cbe_birr", kind: "redirect", mode: () => "sandbox", readiness: () => "not_implemented",
};

export const PROVIDERS: Record<ProviderCode, PaymentProvider> = { cod, bank_transfer: bankTransfer, telebirr, cbe_birr: cbeBirr };

export type Offer = { code: ProviderCode; kind: PaymentProvider["kind"]; available: boolean };

/** Whether this customer may pay with this provider right now. */
export function isOffered(p: PaymentProvider, row: ProviderRow, ctx: { currency: string; country: string; isAdmin: boolean }) {
  if (!row.enabled || !row.currencies.includes(ctx.currency) || !row.countries.includes(ctx.country)) return false;
  const r = p.readiness(row);
  if (r === "not_implemented" || r === "needs_setup") return false;
  if (p.kind !== "redirect") return true;
  if (p.mode() === "live") return r === "production_ready"; // live money needs a recorded sandbox test
  // Sandbox money is not money: on a deployed site only admins may use it.
  return ctx.isAdmin || process.env.NODE_ENV !== "production";
}

export async function listOffers(db: Executor, ctx: { currency: string; country: string; isAdmin: boolean }): Promise<Offer[]> {
  const rows = await db.select().from(paymentProviders).orderBy(paymentProviders.sort);
  return rows.flatMap((row) => {
    const p = PROVIDERS[row.code as ProviderCode];
    return p ? [{ code: p.code, kind: p.kind, available: isOffered(p, row, ctx) }] : [];
  });
}

export async function getProviderRow(db: Executor, code: string) {
  const [row] = await db.select().from(paymentProviders).where(eq(paymentProviders.code, code));
  return row ?? null;
}
