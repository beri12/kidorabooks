"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { listings, orders, sellers, shipments } from "@/db/schema";
import { attempt, clientIp, isUuid, str, type ActionResult } from "@/lib/action";
import { getViewer } from "@/lib/auth";
import { cardColumns, type BookCardData } from "@/lib/catalog";
import { AppError } from "@/lib/errors";
import { saveImage } from "@/lib/files";
import { checkOrderPayments, startGatewayPayment } from "@/lib/gateway";
import { advanceShipment, cancelOrder, placeOrder, submitBankReference, type Order } from "@/lib/orders";
import { normalizePhone } from "@/lib/phone";
import { rateLimit } from "@/lib/rate-limit";

/** Current price and stock for the ids in a browser-side cart. Missing ids are no longer for sale. */
export async function refreshCart(ids: string[]): Promise<BookCardData[]> {
  const clean = ids.filter((i) => typeof i === "string" && isUuid(i)).slice(0, 50);
  if (!clean.length) return [];
  return (await getDb()).select(cardColumns).from(listings).innerJoin(sellers, eq(sellers.id, listings.sellerId))
    .where(and(inArray(listings.id, clean), eq(listings.status, "approved"), eq(sellers.status, "approved")));
}

const Checkout = z.object({
  idempotencyKey: z.uuid(),
  lines: z.array(z.object({ listingId: z.uuid(), quantity: z.number().int().min(1).max(50) })).min(1, "cartEmpty").max(50),
  recipientName: z.string().trim().min(2, "name").max(80, "name"),
  phone: z.string(),
  locationId: z.uuid("locationInvalid"),
  addressLine: z.string().trim().min(3, "address").max(200, "address"),
  landmark: z.string().trim().max(200),
  provider: z.string().max(30),
  expectedTotal: z.number().int().nonnegative(),
  locale: z.enum(["am", "en"]),
});
export type CheckoutInput = z.input<typeof Checkout>;

export async function submitOrder(input: CheckoutInput): Promise<{ error: string } | { url: string }> {
  let url = "";
  const r = await attempt(async () => {
    const p = Checkout.safeParse(input);
    if (!p.success) {
      const code = p.error.issues[0]?.message ?? "";
      throw new AppError(["cartEmpty", "name", "locationInvalid", "address"].includes(code) ? code : "required");
    }
    const phone = normalizePhone(p.data.phone);
    if (!phone) throw new AppError("phone");
    const db = await getDb();
    const viewer = await getViewer();
    await rateLimit(db, `order-ip:${await clientIp()}`, 30, 3600);
    await rateLimit(db, `order-phone:${phone}`, 10, 3600);
    const isAdmin = viewer?.role === "admin";
    const order = await placeOrder(db, { ...p.data, recipientPhone: phone, landmark: p.data.landmark || null, userId: viewer?.id ?? null, isAdmin });
    const page = `/${order.locale}/orders/${order.code}?t=${order.accessToken}`;
    url = `${page}&new=1`;
    if (order.paymentProvider === "telebirr") {
      // The order is already saved: if the gateway is down, the order page offers another try.
      url = await startGatewayPayment(db, order, isAdmin).catch(() => `${page}&gateway=1`);
    }
  });
  return r?.error ? { error: r.error } : { url };
}

/** The holder of the order link, its owner, or an admin. */
async function ownOrder(f: FormData): Promise<{ order: Order; userId: string | null; isAdmin: boolean }> {
  const [order] = await (await getDb()).select().from(orders).where(eq(orders.code, str(f, "code")));
  const v = await getViewer();
  const isAdmin = v?.role === "admin";
  if (!order || !(order.accessToken === str(f, "t") || (v && order.userId === v.id) || isAdmin)) throw new AppError("notFound");
  return { order, userId: v?.id ?? null, isAdmin };
}
const refresh = () => revalidatePath("/[locale]/orders/[code]", "page");

export async function sendTransfer(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const { order, userId } = await ownOrder(f);
    const ref = str(f, "reference", 60).toUpperCase().replace(/\s+/g, "");
    if (!/^[A-Z0-9/-]{6,60}$/.test(ref)) throw new AppError("reference");
    const db = await getDb();
    await rateLimit(db, `transfer:${order.id}`, 10, 3600);
    await submitBankReference(db, order.id, ref, await saveImage(db, f.get("receipt"), "admin", userId));
    refresh();
  });
}

export async function cancelMyOrder(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const { order, userId } = await ownOrder(f);
    await cancelOrder(await getDb(), order.id, userId, "customer");
    refresh();
  });
}

export async function confirmReceived(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const { order, userId } = await ownOrder(f);
    const id = str(f, "shipmentId");
    const db = await getDb();
    const [s] = isUuid(id) ? await db.select().from(shipments).where(and(eq(shipments.id, id), eq(shipments.orderId, order.id))) : [];
    if (!s) throw new AppError("notFound");
    await advanceShipment(db, s.id, "delivered", { userId, as: "buyer" });
    refresh();
  });
}

export async function payOnline(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const { order, isAdmin } = await ownOrder(f);
    const db = await getDb();
    await rateLimit(db, `pay:${order.id}`, 10, 3600);
    redirect(await startGatewayPayment(db, order, isAdmin));
  });
}

export async function checkPayment(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const { order } = await ownOrder(f);
    const db = await getDb();
    await rateLimit(db, `check:${order.id}`, 20, 600);
    let paid = false;
    try { paid = await checkOrderPayments(db, order.id); } catch (e) { console.error("[payments] check", e); throw new AppError("gateway"); }
    if (!paid) throw new AppError("stillPending");
    refresh();
  });
}

export async function trackOrder(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const phone = normalizePhone(str(f, "phone"));
    if (!phone) throw new AppError("phone");
    const db = await getDb();
    await rateLimit(db, `track-ip:${await clientIp()}`, 15, 900);
    const [o] = await db.select().from(orders).where(and(eq(orders.code, str(f, "code").toUpperCase()), eq(orders.recipientPhone, phone)));
    if (!o) throw new AppError("orderNotFound");
    redirect(`/${str(f, "locale") === "en" ? "en" : "am"}/orders/${o.code}?t=${o.accessToken}`);
  });
}
