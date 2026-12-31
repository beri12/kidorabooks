"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { attempt, fields, localeOf, multipart, seg, str, type ActionResult } from "@/lib/action";
import { api } from "@/lib/api";

const refresh = () => revalidatePath("/[locale]/seller", "layout");

export async function applyAsSeller(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    await api("/sell", { method: "POST", body: multipart(f) });
    revalidatePath("/[locale]/sell", "page");
  });
}
export async function createListing(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    await api("/seller/books", { method: "POST", body: multipart(f) });
    redirect(`/${localeOf(f)}/seller/books?added=1`);
  });
}
export async function updateListing(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const path = `/seller/books/${seg(f, "id")}`;
    if (str(f, "intent") === "archive") await api(path, { method: "DELETE" });
    else await api(path, { method: "PATCH", body: fields(f) });
    refresh();
  });
}
export async function moveParcel(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => { await api(`/seller/parcels/${seg(f, "shipmentId")}`, { method: "POST", body: fields(f) }); refresh(); });
}
export async function withdraw(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => { await api("/seller/payouts", { method: "POST", body: fields(f) }); refresh(); });
}
