import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { am } from "../src/i18n/am";
import { en } from "../src/i18n/en";

describe("i18n", () => {
  const leaves = (o: object, p = ""): [string, string][] => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[p + k, v] as [string, string]] : leaves(v, `${p}${k}.`)));
  it("Amharic has the same keys and placeholders as English", () => {
    const e = new Map(leaves(en)), a = new Map(leaves(am));
    expect([...a.keys()].sort()).toEqual([...e.keys()].sort());
    for (const [k, v] of e) expect((a.get(k)!.match(/\{\w+\}/g) ?? []).sort(), k).toEqual((v.match(/\{\w+\}/g) ?? []).sort());
  });
  it("can say every error the API can send", () => {
    const api = path.join(import.meta.dirname, "../../api/src");
    const source = readdirSync(api, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts")).map((f) => readFileSync(path.join(api, f), "utf8")).join("\n");
    const codes = new Set([...source.matchAll(/new AppError\("(\w+)"\)/g)].map((m) => m[1]!));
    expect(codes.size).toBeGreaterThan(25);
    // "stillPending" is worded on the order page.
    expect([...codes].filter((c) => c !== "stillPending" && !(c in en.errors))).toEqual([]);
  });
});
