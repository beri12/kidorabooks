"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { BookCardData, PlacedOrder, PlaceOrderBody } from "@kidora/shared";
import { attempt, fields, localeOf, multipart, seg, str, type ActionResult } from "@/lib/action";
import { api } from "@/lib/api";

/** Current price and stock for the ids in a browser-side cart. Missing ids are no longer for sale. */
export async function refreshCart(ids: string[]): Promise<BookCardData[]> {
  return ids.length ? api(`/books/cards?ids=${encodeURIComponent(ids.join(","))}`) : [];
}

export async function submitOrder(body: PlaceOrderBody): Promise<{ error: string } | { url: string }> {
  let url = "";
  const r = await attempt(async () => {
    const o = await api<PlacedOrder>("/orders", { method: "POST", body });
    url = o.payUrl ?? `/${body.locale === "en" ? "en" : "am"}/orders/${o.code}?t=${o.token}&${o.gatewayDown ? "gateway" : "new"}=1`;
  });
  return r?.error ? { error: r.error } : { url };
}

/** Every order form carries the order's code and the token from its link. */
const onOrder = <T,>(f: FormData, what: string, body?: FormData | object) => api<T>(`/orders/${seg(f, "code")}/${what}`, { method: "POST", body, orderToken: str(f, "t") });
const change = (f: FormData, what: string, body?: FormData | object) => attempt(async () => {
  await onOrder(f, what, body);
  revalidatePath("/[locale]/orders/[code]", "page");
});
export async function sendTransfer(_: ActionResult, f: FormData): Promise<ActionResult> { return change(f, "transfer", multipart(f)); }
export async function cancelMyOrder(_: ActionResult, f: FormData): Promise<ActionResult> { return change(f, "cancel"); }
export async function confirmReceived(_: ActionResult, f: FormData): Promise<ActionResult> { return change(f, "received", fields(f)); }
export async function checkPayment(_: ActionResult, f: FormData): Promise<ActionResult> { return change(f, "check"); }
export async function payOnline(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => redirect((await onOrder<{ payUrl: string }>(f, "pay")).payUrl));
}

export async function trackOrder(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const o = await api<{ code: string; token: string }>("/orders/track", { method: "POST", body: fields(f) });
    redirect(`/${localeOf(f)}/orders/${o.code}?t=${o.token}`);
  });
}

export async function setSaved(id: string, on: boolean): Promise<ActionResult> {
  return attempt(() => api(`/wishlist/${encodeURIComponent(id)}`, { method: on ? "PUT" : "DELETE" }));
}
export async function postReview(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    await api(`/books/${seg(f, "id")}/review`, { method: "PUT", body: fields(f) });
    revalidatePath("/[locale]/books/[slug]", "page");
  });
}
export async function deleteReview(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    await api(`/reviews/${seg(f, "id")}`, { method: "DELETE" });
    revalidatePath("/[locale]/books/[slug]", "page");
  });
}
