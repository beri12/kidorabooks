import { describe, expect, it } from "vitest";
import { directUrl, isLocalDatabase } from "../src/db/url.js";

describe("database address", () => {
  const direct = "postgresql://u:p@ep-x-1.us-east-2.aws.neon.tech/db?sslmode=require";
  it("migrations skip Neon's pooler", () => {
    expect(directUrl(direct.replace("ep-x-1", "ep-x-1-pooler"))).toBe(direct);
    expect(directUrl(direct)).toBe(direct);
  });
  it("leaves other hosts and passwords alone", () => {
    for (const u of ["postgres://u:p@db-pooler.example.com/x", "postgres://u:a-pooler.b@localhost:5432/x"]) expect(directUrl(u)).toBe(u);
  });
  it("only this computer counts as local", () => {
    for (const u of [undefined, "", "postgres://u:p@localhost:5432/x", "postgres://u:p@127.0.0.1/x"]) expect(isLocalDatabase(u)).toBe(true);
    for (const u of [direct, "postgres://localhost:p@db.example.com/x", "nonsense"]) expect(isLocalDatabase(u)).toBe(false);
  });
});
