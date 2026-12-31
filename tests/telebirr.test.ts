import { generateKeyPairSync, type KeyObject } from "node:crypto";
import { describe, expect, it } from "vitest";
import { signFields, TelebirrClient, telebirrConfigFromEnv, verifyFields } from "@/payments/telebirr";
import { isOffered } from "@/payments/registry";
import { telebirr } from "@/payments/telebirr";
import type { ProviderRow } from "@/payments/types";

// A local stand-in for the gateway. This proves our signing and parsing are self-consistent.
// It does NOT prove that Ethio telecom's sandbox accepts them.
const merchant = generateKeyPairSync("rsa", { modulusLength: 2048 });
const gateway = generateKeyPairSync("rsa", { modulusLength: 2048 });
const b64 = (k: KeyObject, t: "pkcs8" | "spki") => k.export({ type: t as "pkcs8", format: "der" }).toString("base64");
const env = {
  TELEBIRR_FABRIC_APP_ID: "fab", TELEBIRR_APP_SECRET: "sec", TELEBIRR_MERCHANT_APP_ID: "app", TELEBIRR_MERCHANT_CODE: "123456",
  TELEBIRR_PRIVATE_KEY: b64(merchant.privateKey, "pkcs8"), TELEBIRR_PUBLIC_KEY: b64(gateway.publicKey, "spki"),
};
function fake(order: Record<string, string>) {
  const calls: { path: string; body: any; headers: any }[] = [];
  const http = (async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname.split("/gateway")[1]!, body = JSON.parse(init.body as string);
    calls.push({ path, body, headers: init.headers });
    if (path === "/payment/v1/token") return Response.json({ token: "Bearer T" });
    if (!verifyFields(body, merchant.publicKey)) return Response.json({ errorCode: "SIGN", errorMsg: "bad signature" }, { status: 400 });
    if (path.endsWith("preOrder")) return Response.json({ code: "0", biz_content: { prepay_id: "PRE1" } });
    return Response.json({ code: "0", biz_content: order });
  }) as unknown as typeof fetch;
  return { calls, client: new TelebirrClient(telebirrConfigFromEnv(env)!, http) };
}

describe("telebirr adapter (fake gateway)", () => {
  it("creates a signed checkout link", async () => {
    const { calls, client } = fake({});
    const url = new URL(await client.checkoutUrl({ reference: "KB1", amount: "650.00", currency: "ETB", title: "Kidora & Books", returnUrl: "https://x/r", notifyUrl: "https://x/n" }));
    expect(calls.map((c) => c.path)).toEqual(["/payment/v1/token", "/payment/v1/merchant/preOrder"]);
    expect(calls[1]!.headers.Authorization).toBe("Bearer T");
    expect(calls[1]!.body.biz_content).toMatchObject({ total_amount: "650.00", trans_currency: "ETB", merch_order_id: "KB1", trade_type: "Checkout" });
    const { version, trade_type, ...signed } = Object.fromEntries(url.searchParams);
    expect(verifyFields(signed, merchant.publicKey)).toBe(true);
    expect(signed.prepay_id).toBe("PRE1");
  });
  it("maps queryOrder results and fails closed", async () => {
    const paid = { merch_order_id: "KB1", order_status: "PAY_SUCCESS", trans_id: "T1", total_amount: "650.00", trans_currency: "ETB" };
    expect(await fake(paid).client.query("KB1")).toEqual({ state: "paid", providerRef: "T1", amount: "650.00", currency: "ETB" });
    expect((await fake({ order_status: "WAIT_PAY" }).client.query("KB1")).state).toBe("pending");
    expect((await fake({}).client.query("KB1")).state).toBe("pending");
    await expect(fake(paid).client.query("OTHER")).rejects.toThrow();
  });
  it("accepts only callbacks signed by the gateway", () => {
    const { client } = fake({});
    const body = { merch_order_id: "KB1", trade_status: "Completed", total_amount: "650.00", trans_id: "T1" };
    const sign = signFields(body, gateway.privateKey);
    expect(client.parseCallback(JSON.stringify({ ...body, sign, sign_type: "SHA256WithRSA" }))).toEqual({ reference: "KB1" });
    const { trans_id, ...wire } = body;
    expect(client.parseCallback(JSON.stringify({ ...wire, transId: "T1", sign }))).toEqual({ reference: "KB1" });
    expect(client.parseCallback(JSON.stringify({ ...body, total_amount: "1.00", sign }))).toBeNull();
    expect(client.parseCallback(JSON.stringify({ ...body, sign: signFields(body, merchant.privateKey) }))).toBeNull();
    expect(client.parseCallback(JSON.stringify(body))).toBeNull();
    expect(client.parseCallback("nope")).toBeNull();
  });
  it("is not configured without every credential", () => expect(telebirrConfigFromEnv({ ...env, TELEBIRR_PUBLIC_KEY: "" })).toBeNull());
});

describe("who may be offered telebirr", () => {
  const row = (config = {}): ProviderRow => ({ code: "telebirr", enabled: true, countries: ["ET"], currencies: ["ETB"], sort: 0, config });
  const ctx = { currency: "ETB", country: "ET", isAdmin: false };
  const withEnv = (extra: Record<string, string>, fn: () => void) => { const old = { ...process.env }; Object.assign(process.env, extra); try { fn(); } finally { process.env = old; } };
  it("nobody without credentials", () => expect(isOffered(telebirr, row(), { ...ctx, isAdmin: true })).toBe(false));
  it("sandbox on a deployed site: admins only", () => withEnv({ ...env, NODE_ENV: "production", TELEBIRR_ENV: "sandbox" }, () => {
    expect(isOffered(telebirr, row(), ctx)).toBe(false);
    expect(isOffered(telebirr, row(), { ...ctx, isAdmin: true })).toBe(true);
  }));
  it("live only after a recorded sandbox payment", () => withEnv({ ...env, NODE_ENV: "production", TELEBIRR_ENV: "production" }, () => {
    expect(isOffered(telebirr, row(), ctx)).toBe(false);
    expect(isOffered(telebirr, row({ sandboxEvidence: "TX12345" }), ctx)).toBe(true);
  }));
});
