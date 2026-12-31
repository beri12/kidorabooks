import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { auditLog } from "@/db/schema";
import { getDict } from "@/i18n";
import { fmt, isLocale } from "@/i18n/config";
import { getViewer } from "@/lib/auth";
import { activeCommissionRules, resolveCommissionBps } from "@/lib/commission";
import { EarningsCalculator } from "@/components/home-widgets";
import { SellerForm } from "@/components/seller-forms";

export default async function Page({ params }: PageProps<"/[locale]/sell">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDict(locale), v = await getViewer(), db = await getDb(), s = v?.seller;
  const bps = resolveCommissionBps(await activeCommissionRules(db), { sellerId: "", sellerType: "individual", categoryId: "" });
  const [last] = s && (s.status === "rejected" || s.status === "suspended") ? await db.select().from(auditLog).where(and(eq(auditLog.subject, s.id), eq(auditLog.action, "seller"))).orderBy(desc(auditLog.createdAt)).limit(1) : [];
  const reason = (last?.detail as { note?: string } | null)?.note;
  const next = encodeURIComponent(`/${locale}/sell`);
  return (
    <div className="wrap max-w-4xl pt-8">
      <h1 className="text-3xl font-extrabold sm:text-4xl">{t.sell.title}</h1><p className="mt-2 max-w-prose text-lg text-soft">{t.sell.lead}</p>
      {!v && <><p className="mt-6">{t.sell.signInFirst}</p><div className="mt-4 flex gap-3"><Link href={`/${locale}/register?next=${next}`} className="btn-main">{t.auth.register}</Link><Link href={`/${locale}/login?next=${next}`} className="btn-line">{t.auth.signIn}</Link></div><div className="mt-10 rounded-3xl bg-indigo p-6 text-white sm:p-8"><EarningsCalculator bps={bps} /></div></>}
      {s && <div className={`mt-6 rounded-2xl p-5 ${s.status === "approved" ? "bg-green text-white" : "bg-meskel/25"}`}><p className="font-display text-xl font-bold">{s.name}: {t.sell.status[s.status]}</p>
        <p>{s.status === "pending" ? t.sell.pendingBody : s.status === "rejected" ? t.sell.rejectedBody : s.status === "suspended" ? t.sell.suspendedBody : ""}</p>{reason && <p className="mt-1 font-semibold">{fmt(t.sell.reason, { r: reason })}</p>}
        {s.status === "approved" && <Link href={`/${locale}/seller`} className="btn-main btn-sm mt-3">{t.nav.sellerHub}</Link>}</div>}
      {v && (!s || s.status === "rejected") && <div className="mt-8"><SellerForm prior={s ? { type: s.type, name: s.name, bio: s.bio, licenseNumber: s.licenseNumber } : null} /></div>}
    </div>
  );
}
