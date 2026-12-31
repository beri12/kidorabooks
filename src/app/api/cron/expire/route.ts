import { timingSafeEqual } from "node:crypto";
import { getDb } from "@/db";
import { reconcileGatewayPayments } from "@/lib/gateway";
import { expireUnpaidOrders } from "@/lib/orders";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== want.length || !timingSafeEqual(given, want)) return new Response(null, { status: 401 });
  const db = await getDb();
  const settled = await reconcileGatewayPayments(db);
  return Response.json({ settled, expired: await expireUnpaidOrders(db) });
}
