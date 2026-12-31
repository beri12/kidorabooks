import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { paymentEvents, payments } from "@/db/schema";
import { verifyPayment } from "@/lib/gateway";
import { PROVIDERS } from "@/payments/registry";
import type { ProviderCode } from "@/payments/types";

export async function POST(req: Request, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const p = PROVIDERS[provider as ProviderCode];
  if (!p?.parseCallback || !p.verify) return Response.json({ success: false }, { status: 404 });

  const raw = await req.text();
  if (raw.length > 20_000) return Response.json({ success: false }, { status: 413 });
  let parsed: { reference: string } | null;
  try { parsed = p.parseCallback(raw); } catch { return Response.json({ success: false }, { status: 503 }); }
  if (!parsed) {
    console.warn(`[payments] rejected unsigned or invalid ${provider} callback`);
    return Response.json({ success: false }, { status: 401 });
  }
  const db = await getDb();
  await db.insert(paymentEvents).values({ provider, reference: parsed.reference, payload: JSON.parse(raw) });
  const [payment] = await db.select().from(payments).where(eq(payments.reference, parsed.reference));
  if (!payment || payment.provider !== provider) return Response.json({ success: false }, { status: 404 });
  try {
    await verifyPayment(db, payment);
    return Response.json({ success: true });
  } catch (e) {
    console.error("[payments] callback verification failed", e);
    return Response.json({ success: false }, { status: 500 }); // asks the gateway to retry
  }
}
