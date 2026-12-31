import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { files } from "@/db/schema";
import { getViewer } from "@/lib/auth";

export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const [f] = await (await getDb()).select().from(files).where(eq(files.id, id));
  // IDs and receipts: admins only, and a 404 so their existence isn't revealed.
  if (!f || (f.visibility !== "public" && (await getViewer())?.role !== "admin")) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(f.data), {
    headers: {
      "Content-Type": f.mime,
      "Content-Disposition": "inline",
      "Cache-Control": f.visibility === "public" ? "public, max-age=31536000, immutable" : "private, no-store",
    },
  });
}
