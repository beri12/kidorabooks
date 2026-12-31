"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, type Db } from "@/db";
import { auditLog, categories, commissionRules, COMMISSION_SCOPES, deliveryRates, listings, locations, paymentProviders, payments, sellers, SELLER_TYPES, type CommissionScope, type ListingStatus, type SellerStatus, type ShipmentStatus } from "@/db/schema";
import { attempt, isUuid, str, uuidField, type ActionResult } from "@/lib/action";
import { requireAdmin } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { decidePayout } from "@/lib/ledger";
import { parseMoney } from "@/lib/money";
import { advanceShipment, cancelOrder, markRefunded, rejectBankTransfer, settlePayment } from "@/lib/orders";
import { saveSettings } from "@/lib/settings";
import { getProviderRow, PROVIDERS } from "@/payments/registry";
import type { ProviderCode } from "@/payments/types";

/** Every admin action: check the role, run, write the audit log, refresh. */
function admin(action: string, f: FormData, fn: (db: Db, adminId: string) => Promise<{ subject: string; detail?: unknown }>) {
  return attempt(async () => {
    const v = await requireAdmin();
    const db = await getDb();
    const { subject, detail } = await fn(db, v.id);
    await db.insert(auditLog).values({ actorId: v.id, action, subject, detail: detail ?? null });
    revalidatePath("/[locale]/admin", "layout");
  });
}
type P = [ActionResult, FormData];

const SELLER_MOVES: Record<string, { from: SellerStatus[]; to: SellerStatus }> = {
  approve: { from: ["pending", "rejected"], to: "approved" }, reject: { from: ["pending"], to: "rejected" },
  suspend: { from: ["approved"], to: "suspended" }, restore: { from: ["suspended"], to: "approved" },
};
export async function decideSeller(...[, f]: P) {
  return admin("seller", f, async (db) => {
    const id = uuidField(f, "id"), intent = str(f, "intent"), note = str(f, "note", 500);
    const move = SELLER_MOVES[intent];
    const [s] = await db.select().from(sellers).where(eq(sellers.id, id));
    if (!s || !move?.from.includes(s.status)) throw new AppError("notAllowed");
    if ((intent === "reject" || intent === "suspend") && !note) throw new AppError("required");
    await db.update(sellers).set({ status: move.to }).where(eq(sellers.id, id));
    return { subject: id, detail: { intent, note } };
  });
}

export async function decideListing(...[, f]: P) {
  return admin("listing", f, async (db) => {
    const id = uuidField(f, "id"), intent = str(f, "intent"), note = str(f, "note", 500);
    const to: ListingStatus | undefined = ({ approve: "approved", reject: "rejected" } as const)[intent];
    if (!to) throw new AppError("notAllowed");
    if (to === "rejected" && !note) throw new AppError("required");
    const [l] = await db.update(listings).set({ status: to, reviewNote: note || null }).where(eq(listings.id, id)).returning();
    if (!l) throw new AppError("notFound");
    return { subject: id, detail: { intent, note } };
  });
}

export async function decideTransfer(...[, f]: P) {
  return admin("bank_transfer", f, async (db, by) => {
    const id = uuidField(f, "id"), intent = str(f, "intent"), note = str(f, "note", 300);
    const [p] = await db.select().from(payments).where(eq(payments.id, id));
    if (!p || p.provider !== "bank_transfer" || p.status !== "in_review" || !p.providerRef) throw new AppError("notAllowed");
    if (intent === "confirm") await settlePayment(db, id, p.providerRef, by);
    else if (intent === "reject") {
      if (!note) throw new AppError("required");
      await rejectBankTransfer(db, id, by, note);
    } else throw new AppError("notAllowed");
    return { subject: p.orderId, detail: { intent, note, ref: p.providerRef } };
  });
}

export async function adminParcel(...[, f]: P) {
  return admin("parcel", f, async (db, by) => {
    const id = uuidField(f, "shipmentId"), to = str(f, "to") as ShipmentStatus;
    await advanceShipment(db, id, to, { userId: by, as: "admin" });
    return { subject: id, detail: { to } };
  });
}

export async function adminOrder(...[, f]: P) {
  return admin("order", f, async (db, by) => {
    const id = uuidField(f, "id"), intent = str(f, "intent"), note = str(f, "note", 300);
    if (!note) throw new AppError("required");
    if (intent === "cancel") await cancelOrder(db, id, by, note, str(f, "returned") === "1");
    else if (intent === "refund") await markRefunded(db, id, by, note);
    else throw new AppError("notAllowed");
    return { subject: id, detail: { intent, note } };
  });
}

export async function saveCommission(...[, f]: P) {
  return admin("commission", f, async (db) => {
    if (str(f, "intent") === "delete") {
      const id = uuidField(f, "id");
      const [r] = await db.select().from(commissionRules).where(eq(commissionRules.id, id));
      if (!r || r.scope === "global") throw new AppError("notAllowed");
      await db.delete(commissionRules).where(eq(commissionRules.id, id));
      return { subject: id, detail: { deleted: r } };
    }
    const pct = str(f, "percent");
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(pct) || Number(pct) > 100) throw new AppError("required");
    const percentBps = Math.round(Number(pct) * 100);
    const id = str(f, "id");
    if (id) {
      await db.update(commissionRules).set({ percentBps }).where(eq(commissionRules.id, uuidField(f, "id")));
      return { subject: id, detail: { percentBps } };
    }
    const [scope, target = ""] = str(f, "target").split(":") as [CommissionScope, string?];
    if (!COMMISSION_SCOPES.includes(scope) || scope === "global") throw new AppError("required");
    const exists = scope === "seller_type" ? (SELLER_TYPES as readonly string[]).includes(target)
      : isUuid(target) && (scope === "category" ? await db.select().from(categories).where(eq(categories.id, target)) : await db.select().from(sellers).where(eq(sellers.id, target))).length > 0;
    if (!exists) throw new AppError("required");
    const [r] = await db.insert(commissionRules).values({ scope, target, percentBps }).onConflictDoNothing().returning();
    if (!r) throw new AppError("exists");
    return { subject: r.id, detail: { scope, target, percentBps } };
  });
}

export async function saveDelivery(...[, f]: P) {
  return admin("delivery", f, async (db) => {
    const locationId = uuidField(f, "locationId");
    const [loc] = await db.select().from(locations).where(eq(locations.id, locationId));
    if (!loc) throw new AppError("notFound");
    if (str(f, "intent") === "inherit") {
      if (!loc.parentId) throw new AppError("notAllowed");
      await db.delete(deliveryRates).where(eq(deliveryRates.locationId, locationId));
      return { subject: locationId, detail: { inherit: true } };
    }
    const baseFee = parseMoney(str(f, "baseFee")), extraParcelFee = parseMoney(str(f, "extraParcelFee") || "0");
    const freeRaw = str(f, "freeOver"), freeOver = freeRaw ? parseMoney(freeRaw) : null;
    const etaMinDays = Number(str(f, "etaMinDays")), etaMaxDays = Number(str(f, "etaMaxDays"));
    if (baseFee === null || extraParcelFee === null || (freeRaw && freeOver === null) || !Number.isInteger(etaMinDays) || !Number.isInteger(etaMaxDays) || etaMinDays < 0 || etaMaxDays < etaMinDays || etaMaxDays > 90) throw new AppError("required");
    const values = { baseFee, extraParcelFee, freeOver, etaMinDays, etaMaxDays, codEnabled: f.get("codEnabled") === "on", updatedAt: new Date() };
    await db.insert(deliveryRates).values({ locationId, currency: "ETB", ...values })
      .onConflictDoUpdate({ target: [deliveryRates.locationId, deliveryRates.currency], set: values });
    return { subject: locationId, detail: values };
  });
}

export async function adminPayout(...[, f]: P) {
  return admin("payout", f, async (db) => {
    const id = uuidField(f, "id"), intent = str(f, "intent"), text = str(f, "note", 200);
    if (intent !== "approve" && intent !== "pay" && intent !== "reject") throw new AppError("notAllowed");
    await decidePayout(db, id, intent, text);
    return { subject: id, detail: { intent, text } };
  });
}

export async function saveProvider(...[, f]: P) {
  return admin("payment_provider", f, async (db) => {
    const code = str(f, "code") as ProviderCode, intent = str(f, "intent");
    const p = PROVIDERS[code], row = await getProviderRow(db, code);
    if (!p || !row) throw new AppError("notFound");
    const config = { ...row.config };
    let enabled = row.enabled;
    if (intent === "toggle") {
      if (!enabled && ["not_implemented", "needs_setup"].includes(p.readiness(row))) throw new AppError("notAllowed");
      enabled = !enabled;
    } else if (intent === "addAccount" && code === "bank_transfer") {
      const a = { bank: str(f, "bank", 80), accountName: str(f, "accountName", 100), accountNumber: str(f, "accountNumber", 40) };
      if (!a.bank || !a.accountName || !a.accountNumber) throw new AppError("account");
      config.bankAccounts = [...(config.bankAccounts ?? []), a];
    } else if (intent === "removeAccount" && code === "bank_transfer") {
      config.bankAccounts = (config.bankAccounts ?? []).filter((a) => a.accountNumber !== str(f, "accountNumber", 40));
      if (!config.bankAccounts.length) enabled = false;
    } else if (intent === "evidence" && p.kind === "redirect") {
      const ref = str(f, "evidence", 80);
      if (ref.length < 6 || p.readiness(row) === "needs_setup" || p.readiness(row) === "not_implemented") throw new AppError("notAllowed");
      config.sandboxEvidence = ref;
      config.sandboxTestedAt = new Date().toISOString();
    } else throw new AppError("notAllowed");
    await db.update(paymentProviders).set({ enabled, config }).where(eq(paymentProviders.code, code));
    return { subject: code, detail: { intent, enabled } };
  });
}

export async function savePlatformSettings(...[, f]: P) {
  return admin("settings", f, async (db) => {
    const payoutHoldDays = Number(str(f, "payoutHoldDays")), unpaidExpiryHours = Number(str(f, "unpaidExpiryHours")), minPayout = parseMoney(str(f, "minPayout"));
    if (!Number.isInteger(payoutHoldDays) || payoutHoldDays < 0 || payoutHoldDays > 90 || !Number.isInteger(unpaidExpiryHours) || unpaidExpiryHours < 1 || unpaidExpiryHours > 336 || !minPayout) throw new AppError("required");
    const values = { payoutHoldDays, unpaidExpiryHours, minPayout };
    await saveSettings(db, values);
    return { subject: "settings", detail: values };
  });
}
