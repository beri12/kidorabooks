import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import "../globals.css";
import { getDb } from "@/db";
import { categories } from "@/db/schema";
import { getDict } from "@/i18n";
import { isLocale, tr } from "@/i18n/config";
import { getViewer } from "@/lib/auth";
import { CartProvider } from "@/components/cart";
import { CartDrawer } from "@/components/cart-drawer";
import { BottomNav, Header, Logo } from "@/components/header";
import { I18nProvider } from "@/components/i18n";
import { Motion, TibebBand } from "@/components/motion";

export const dynamic = "force-dynamic";
export const viewport: Viewport = { themeColor: "#093f30", width: "device-width", initialScale: 1 };

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getDict(locale);
  return {
    metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
    title: { default: t.meta.title, template: "%s · Kidora Books" }, description: t.meta.description,
    alternates: { languages: { am: "/am", en: "/en" } }, icons: { icon: "/icon.svg" },
  };
}

export default async function Layout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDict(locale), L = (p: string) => `/${locale}${p}`;
  const [viewer, cats] = await Promise.all([getViewer(), getDb().then((db) => db.select().from(categories).orderBy(categories.sort))]);
  return (
    <html lang={locale}>
      <body>
        <I18nProvider locale={locale} t={t}>
          <CartProvider>
            <Motion>
              <Header cats={cats.map((c) => ({ slug: c.slug, name: tr(c.name, locale) }))} user={viewer && { name: viewer.name, admin: viewer.role === "admin", seller: viewer.seller?.status === "approved" }} />
              <main id="main" className="min-h-[60vh]">{children}</main>
              <footer className="mt-20 pb-24 md:pb-0">
                <TibebBand seed="footer" />
                <div className="bg-deep text-white">
                  <div className="wrap grid gap-8 py-10 sm:grid-cols-[2fr_1fr_1fr]">
                    <div><Logo /><p className="mt-3 max-w-sm text-white/85">{t.footer.about}</p><p className="mt-2 text-sm text-white/75">{t.footer.payments}</p></div>
                    <nav aria-label={t.footer.help} className="grid content-start gap-2"><p className="font-bold">{t.footer.help}</p><Link className="hover:underline" href={L("/books")}>{t.browse.title}</Link><Link className="hover:underline" href={L("/track")}>{t.nav.track}</Link></nav>
                    <nav aria-label={t.footer.sell} className="grid content-start gap-2"><p className="font-bold">{t.footer.sell}</p><Link className="hover:underline" href={L("/sell")}>{t.sell.title}</Link></nav>
                  </div>
                </div>
              </footer>
              <CartDrawer />
              <BottomNav signedIn={!!viewer} />
            </Motion>
          </CartProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
