import { describe, expect, it } from "vitest";
import { am } from "@/i18n/am";
import { en } from "@/i18n/en";
import { formatDate } from "@/i18n/config";
import { commissionAmount, resolveCommissionBps } from "@/lib/commission";
import { findRate, quoteDelivery } from "@/lib/delivery";
import { sniffImage } from "@/lib/files";
import { formatMoney, parseMoney, toDecimalString } from "@/lib/money";
import { normalizePhone } from "@/lib/phone";
import { foldText } from "@/lib/search";

describe("phone", () => {
  it.each(["0911234567", "911234567", "+251 91 123 4567", "251911234567", "00251911234567", "+2510911234567"])("accepts %s", (p) => expect(normalizePhone(p)).toBe("+251911234567"));
  it("accepts Safaricom", () => expect(normalizePhone("0712345678")).toBe("+251712345678"));
  it.each(["0111234567", "091123456", "09112345678", "+254711234567", "abc", ""])("rejects %s", (p) => expect(normalizePhone(p)).toBeNull());
});
describe("money", () => {
  it("parses and formats without floating point drift", () => {
    expect(parseMoney("1,250.50")).toBe(125050);
    expect(parseMoney("19.99")).toBe(1999);
    expect(parseMoney("0.1")).toBe(10);
    for (const bad of ["-5", "1.234", "1e3", "", "abc"]) expect(parseMoney(bad)).toBeNull();
    expect(toDecimalString(125050)).toBe("1250.50");
    expect(formatMoney(65000, "ETB", "am")).toBe("650 ብር");
    expect(formatMoney(125050, "ETB", "en")).toBe("ETB 1,250.50");
  });
});
describe("Amharic search folding", () => {
  it("treats homophone letters as equal", () => {
    expect(foldText("ፀሐይ")).toBe(foldText("ጸሀይ"));
    expect(foldText("ዓለማየሁ")).toBe(foldText("አለማየሁ"));
    expect(foldText("ሠላም")).toBe(foldText("ሰላም"));
    expect(foldText("ሐዲስ")).toBe(foldText("ሃዲስ"));
  });
  it("strips LIKE wildcards", () => expect(foldText("100%_a")).toBe("100 a"));
});
describe("commission", () => {
  const s = { sellerId: "s", sellerType: "author" as const, categoryId: "c" };
  const g = { scope: "global" as const, target: null, percentBps: 1000 }, t = { scope: "seller_type" as const, target: "author", percentBps: 700 }, c = { scope: "category" as const, target: "c", percentBps: 500 }, x = { scope: "seller" as const, target: "s", percentBps: 0 };
  it("most specific rule wins", () => {
    expect(resolveCommissionBps([], s)).toBe(0);
    expect(resolveCommissionBps([g], s)).toBe(1000);
    expect(resolveCommissionBps([g, t], s)).toBe(700);
    expect(resolveCommissionBps([g, t, c], s)).toBe(500);
    expect(resolveCommissionBps([g, t, c, x], s)).toBe(0);
    expect(resolveCommissionBps([g, { ...t, target: "publisher" }], s)).toBe(1000);
  });
  it("rounds to the santim", () => expect(commissionAmount(3333, 1050)).toBe(350));
});
describe("delivery", () => {
  const rate = { locationId: "r", currency: "ETB", baseFee: 100, extraParcelFee: 30, freeOver: 1000, etaMinDays: 1, etaMaxDays: 2, codEnabled: true, updatedAt: new Date() };
  it("inherits from the nearest ancestor", () => {
    const nodes = [{ id: "r", parentId: null }, { id: "a", parentId: "r" }, { id: "b", parentId: "r" }];
    expect(findRate("a", nodes, [rate])).toBe(rate);
    const own = { ...rate, locationId: "b" };
    expect(findRate("b", nodes, [rate, own])).toBe(own);
    expect(findRate("zzz", nodes, [rate])).toBeNull();
  });
  it("charges per extra parcel and honours the free threshold", () => {
    expect(quoteDelivery(rate, 999, 3).fee).toBe(160);
    expect(quoteDelivery(rate, 1000, 3).fee).toBe(0);
  });
});
describe("uploads", () => it("trusts bytes, not names", () => {
  expect(sniffImage(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
  expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
}));
describe("i18n", () => {
  const leaves = (o: object, p = ""): [string, string][] => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[p + k, v] as [string, string]] : leaves(v, `${p}${k}.`)));
  it("Amharic has the same keys and placeholders as English", () => {
    const e = new Map(leaves(en)), a = new Map(leaves(am));
    expect([...a.keys()].sort()).toEqual([...e.keys()].sort());
    for (const [k, v] of e) expect((a.get(k)!.match(/\{\w+\}/g) ?? []).sort(), k).toEqual((v.match(/\{\w+\}/g) ?? []).sort());
  });
  it("uses the Ethiopian calendar in Amharic", () => expect(formatDate(new Date("2026-12-31T12:00:00Z"), "am")).toContain("2019"));
});
