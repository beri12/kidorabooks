"use server";
import { revalidatePath } from "next/cache";
import { attempt, fields, seg, str, type ActionResult } from "@/lib/action";
import { api } from "@/lib/api";

/** The API checks the role and writes the audit log. */
const send = (f: FormData, path: string, method: "POST" | "PUT" | "DELETE" = "POST") => attempt(async () => {
  await api(`/admin/${path}`, { method, body: method === "DELETE" ? undefined : fields(f) });
  revalidatePath("/[locale]/admin", "layout");
});
type P = [ActionResult, FormData];

export async function decideSeller(...[, f]: P) { return send(f, `sellers/${seg(f, "id")}`); }
export async function decideListing(...[, f]: P) { return send(f, `listings/${seg(f, "id")}`); }
export async function decideTransfer(...[, f]: P) { return send(f, `transfers/${seg(f, "id")}`); }
export async function adminParcel(...[, f]: P) { return send(f, `parcels/${seg(f, "shipmentId")}`); }
export async function adminOrder(...[, f]: P) { return send(f, `orders/${seg(f, "id")}`); }
export async function adminPayout(...[, f]: P) { return send(f, `payouts/${seg(f, "id")}`); }
export async function saveProvider(...[, f]: P) { return send(f, `payments/${seg(f, "code")}`); }
export async function savePlatformSettings(...[, f]: P) { return send(f, "settings", "PUT"); }
export async function saveCommission(...[, f]: P) {
  if (!str(f, "id")) return send(f, "commissions");
  return send(f, `commissions/${seg(f, "id")}`, str(f, "intent") === "delete" ? "DELETE" : "PUT");
}
export async function saveDelivery(...[, f]: P) {
  return send(f, `delivery/${seg(f, "locationId")}`, str(f, "intent") === "inherit" ? "DELETE" : "PUT");
}
