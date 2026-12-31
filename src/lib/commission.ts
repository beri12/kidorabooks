import { eq } from "drizzle-orm";
import { commissionRules, type CommissionScope, type SellerType } from "@/db/schema";
import type { Executor } from "@/db";

type Rule = { scope: CommissionScope; target: string | null; percentBps: number };
type Subject = { sellerId: string; sellerType: SellerType; categoryId: string };

/** Most specific rule wins. */
const ORDER: CommissionScope[] = ["seller", "category", "seller_type", "global"];

export function resolveCommissionBps(rules: Rule[], s: Subject): number {
  const targets: Record<CommissionScope, string | null> = {
    seller: s.sellerId, category: s.categoryId, seller_type: s.sellerType, global: null,
  };
  for (const scope of ORDER) {
    const hit = rules.find((r) => r.scope === scope && r.target === targets[scope]);
    if (hit) return hit.percentBps;
  }
  return 0;
}

export { commissionAmount } from "./commission-math";

export const activeCommissionRules = (db: Executor) => db.select().from(commissionRules).where(eq(commissionRules.active, true));
