import { constants, createPrivateKey, createPublicKey, randomInt, sign, verify, type KeyObject } from "node:crypto";
import type { PaymentProvider, VerifyResult } from "./types.js";

/**
 * Telebirr H5 C2B web checkout: fabric token → signed preOrder → signed redirect → callback + queryOrder.
 *
 * Written to https://developer.ethiotelecom.et/docs ("H5 C2B Web Payment Integration Quick Guide").
 * STATUS: implemented. The signature format is checked against the official worked example and the rest against a
 * local fake gateway (tests/telebirr.test.ts). It has NOT been run against Ethio telecom's sandbox: that needs
 * merchant credentials.
 */
export type TelebirrConfig = {
  apiBase: string; webBase: string; fabricAppId: string; appSecret: string;
  merchantAppId: string; merchantCode: string; privateKey: KeyObject; publicKey: KeyObject;
};

const HOSTS = {
  sandbox: "https://developerportal.ethiotelebirr.et:38443",
  production: "https://superapp.ethiomobilemoney.et:38443",
};

/** Keys are issued as bare base64 DER; .env files often flatten PEM newlines. */
function toPem(raw: string, label: "PRIVATE KEY" | "PUBLIC KEY") {
  const v = raw.trim().replace(/\\n/g, "\n");
  if (v.includes("-----BEGIN")) return v;
  return `-----BEGIN ${label}-----\n${v.replace(/\s+/g, "").match(/.{1,64}/g)!.join("\n")}\n-----END ${label}-----\n`;
}

export function telebirrConfigFromEnv(env: Record<string, string | undefined> = process.env): TelebirrConfig | null {
  const { TELEBIRR_FABRIC_APP_ID: a, TELEBIRR_APP_SECRET: b, TELEBIRR_MERCHANT_APP_ID: c, TELEBIRR_MERCHANT_CODE: d, TELEBIRR_PRIVATE_KEY: e, TELEBIRR_PUBLIC_KEY: f } = env;
  if (!a || !b || !c || !d || !e || !f) return null;
  const host = env.TELEBIRR_ENV === "production" ? HOSTS.production : HOSTS.sandbox;
  try {
    return {
      apiBase: `${host}/apiaccess/payment/gateway`, webBase: env.TELEBIRR_CHECKOUT_URL || `${host}/payment/web/paygate`,
      fabricAppId: a, appSecret: b, merchantAppId: c, merchantCode: d,
      privateKey: createPrivateKey(toPem(e, "PRIVATE KEY")), publicKey: createPublicKey(toPem(f, "PUBLIC KEY")),
    };
  } catch {
    console.error("[telebirr] TELEBIRR_PRIVATE_KEY or TELEBIRR_PUBLIC_KEY is not a valid RSA key");
    return null;
  }
}

type Fields = Record<string, unknown>;
const UNSIGNED = new Set(["sign", "sign_type", "header", "refund_info", "openType", "raw_request", "biz_content", "wallet_reference_data"]);

/** Flatten biz_content into the top level, drop unsigned fields, sort, join as k=v&k=v. */
export function canonicalString(o: Fields) {
  const flat = { ...o, ...((o.biz_content as Fields | undefined) ?? {}) };
  return Object.keys(flat).filter((k) => !UNSIGNED.has(k)).sort().map((k) => `${k}=${String(flat[k])}`).join("&");
}
const PSS = { padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: 32 };
export const signFields = (o: Fields, key: KeyObject) => sign("sha256", Buffer.from(canonicalString(o)), { key, ...PSS }).toString("base64");

export function verifyFields(o: Fields, key: KeyObject) {
  if (typeof o.sign !== "string" || !o.sign) return false;
  const signature = Buffer.from(o.sign.replace(/ /g, "+"), "base64");
  const variants = [o];
  // Callbacks carry `transId` but are reported to be signed as `trans_id`.
  if ("transId" in o && !("trans_id" in o)) {
    const { transId, ...rest } = o;
    variants.push({ ...rest, trans_id: transId });
  }
  return variants.some((v) => verify("sha256", Buffer.from(canonicalString(v)), { key, ...PSS }, signature));
}

const nonce = () => Array.from({ length: 32 }, () => "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"[randomInt(36)]).join("");
const stamp = () => Math.floor(Date.now() / 1000).toString();

export class TelebirrClient {
  constructor(private c: TelebirrConfig, private http: typeof fetch = fetch) {}

  private async post(path: string, body: Fields, token?: string) {
    const res = await this.http(`${this.c.apiBase}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-APP-Key": this.c.fabricAppId, ...(token ? { Authorization: token } : {}) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    const text = await res.text();
    let json: Fields;
    try { json = JSON.parse(text); } catch { throw new Error(`telebirr ${path}: HTTP ${res.status}, not JSON`); }
    if (!res.ok || json.errorCode) throw new Error(`telebirr ${path}: HTTP ${res.status} ${json.errorCode ?? ""} ${json.errorMsg ?? ""}`);
    // Business errors arrive as HTTP 200 with result: "FAIL".
    if (json.result === "FAIL") throw new Error(`telebirr ${path}: ${json.code ?? ""} ${json.msg ?? ""}`);
    return json;
  }

  private async token() {
    const { token } = await this.post("/payment/v1/token", { appSecret: this.c.appSecret });
    if (typeof token !== "string") throw new Error("telebirr: no fabric token returned");
    return token;
  }

  private signed(method: string, biz: Fields) {
    const req: Fields = { timestamp: stamp(), nonce_str: nonce(), method, version: "1.0", biz_content: biz };
    return { ...req, sign: signFields(req, this.c.privateKey), sign_type: "SHA256WithRSA" };
  }

  async checkoutUrl(p: { reference: string; amount: string; currency: string; title: string; returnUrl: string; notifyUrl: string }) {
    const token = await this.token();
    const res = await this.post("/payment/v1/merchant/preOrder", this.signed("payment.preorder", {
      notify_url: p.notifyUrl, redirect_url: p.returnUrl,
      appid: this.c.merchantAppId, merch_code: this.c.merchantCode, merch_order_id: p.reference,
      trade_type: "Checkout", title: p.title.replace(/[^\p{L}\p{N} ]/gu, "").slice(0, 100),
      total_amount: p.amount, trans_currency: p.currency, timeout_express: "120m", business_type: "BuyGoods",
      payee_type: "5000", payee_identifier: this.c.merchantCode, payee_identifier_type: "04",
    }), token);
    const prepayId = (res.biz_content as Fields | undefined)?.prepay_id;
    if (typeof prepayId !== "string") throw new Error("telebirr: no prepay_id returned");

    const raw: Fields = { appid: this.c.merchantAppId, merch_code: this.c.merchantCode, nonce_str: nonce(), prepay_id: prepayId, timestamp: stamp() };
    const q = new URLSearchParams({ ...(raw as Record<string, string>), sign: signFields(raw, this.c.privateKey), sign_type: "SHA256WithRSA", version: "1.0", trade_type: "Checkout" });
    return `${this.c.webBase}?${q}`;
  }

  async query(reference: string): Promise<VerifyResult> {
    const token = await this.token();
    const res = await this.post("/payment/v1/merchant/queryOrder", this.signed("payment.queryorder", {
      appid: this.c.merchantAppId, merch_code: this.c.merchantCode, merch_order_id: reference,
    }), token);
    const b = (res.biz_content ?? {}) as Record<string, string | undefined>;
    if (b.merch_order_id && b.merch_order_id !== reference) throw new Error("telebirr: queryOrder answered for another order");
    const status = String(b.order_status ?? b.trade_status ?? "").toUpperCase();
    if (status === "PAY_SUCCESS") {
      const providerRef = b.trans_id || b.payment_order_id;
      if (!providerRef || !b.total_amount || !b.trans_currency) throw new Error("telebirr: incomplete success response");
      return { state: "paid", providerRef, amount: b.total_amount, currency: b.trans_currency };
    }
    return { state: status === "PAY_FAILED" || status === "ORDER_CLOSED" ? "failed" : "pending" };
  }

  parseCallback(rawBody: string): { reference: string } | null {
    let o: Fields;
    try { o = JSON.parse(rawBody); } catch { return null; }
    if (!o || typeof o !== "object") return null;
    if (o.data && typeof o.data === "object") o = o.data as Fields;
    if (!verifyFields(o, this.c.publicKey)) return null;
    return typeof o.merch_order_id === "string" ? { reference: o.merch_order_id } : null;
  }
}

function client() {
  const c = telebirrConfigFromEnv();
  if (!c) throw new Error("telebirr is not configured");
  return new TelebirrClient(c);
}

export const telebirr: PaymentProvider = {
  code: "telebirr",
  kind: "redirect",
  mode: () => (process.env.TELEBIRR_ENV === "production" ? "live" : "sandbox"),
  readiness(row) {
    if (!telebirrConfigFromEnv()) return "needs_setup";
    if (!row.config.sandboxEvidence) return "implemented";
    return this.mode() === "live" ? "production_ready" : "sandbox_tested";
  },
  start: async (p) => ({ url: await client().checkoutUrl(p) }),
  verify: (reference) => client().query(reference),
  parseCallback: (raw) => client().parseCallback(raw),
};
