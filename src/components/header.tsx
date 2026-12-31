"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import type { Locale } from "@/i18n/config";
import { useCart } from "./cart";
import { useI18n } from "./i18n";
import { Icon, type IconName } from "./icons";

type Cat = { slug: string; name: string };

export function Logo() {
  return (
    <span className="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight">
      <svg viewBox="0 0 14 14" className="size-9" shapeRendering="crispEdges" aria-hidden>
        <path d="M0 0h14v14H0z" fill="#f6b91a" /><path d="M6 1h2v2h2v2h2v4h-2v2H8v2H6v-2H4V9H2V5h2V3h2z" fill="#093f30" /><path d="M6 4h2v2h2v2H8v2H6V8H4V6h2z" fill="#fff" /><path d="M6 6h2v2H6z" fill="#b8263b" />
      </svg>
      Kidora<span className="-ml-1 font-medium max-[380px]:hidden">Books</span>
    </span>
  );
}

function LanguageSwitch() {
  const { locale, t } = useI18n();
  const path = usePathname();
  const router = useRouter();
  const other: Locale = locale === "am" ? "en" : "am";
  const href = path.replace(/^\/(am|en)(?=\/|$)/, `/${other}`);
  return (
    <a href={href} hrefLang={other} aria-label={other === "am" ? "ወደ አማርኛ ቀይር" : "Switch to English"} title={t.nav.language}
      onClick={(e) => {
        e.preventDefault();
        document.cookie = `kb_locale=${other}; path=/; max-age=31536000; samesite=lax`;
        router.replace(href + window.location.search, { scroll: false }); // keeps filters, cart and place
      }}
      className="relative grid h-10 w-[84px] shrink-0 grid-cols-2 items-center rounded-full bg-white/15 text-center text-sm font-bold">
      <span className={`absolute inset-y-1 left-1 w-[38px] rounded-full bg-meskel transition-transform duration-500 ease-(--ease-spring) ${locale === "en" ? "translate-x-[38px]" : ""}`} />
      <span lang="am" className={`relative transition-colors ${locale === "am" ? "text-ink" : ""}`}>አማ</span>
      <span lang="en" className={`relative transition-colors ${locale === "en" ? "text-ink" : ""}`}>EN</span>
    </a>
  );
}

function CartButton() {
  const { t } = useI18n();
  const { count, ready, setOpen } = useCart();
  return (
    <button type="button" data-cart-target onClick={() => setOpen(true)} aria-label={`${t.nav.cart} (${ready ? count : 0})`} className="relative flex h-11 items-center gap-2 rounded-full px-3 font-semibold hover:bg-white/10">
      <Icon name="cart" className="size-7" />
      {ready && count > 0 && <span key={count} className="pop absolute left-7 top-0 grid h-5 min-w-5 place-items-center rounded-full bg-meskel px-1 text-xs font-bold text-ink">{count}</span>}
      <span className="hidden lg:inline">{t.nav.cart}</span>
    </button>
  );
}

function Search({ cats }: { cats: Cat[] }) {
  const { locale, t } = useI18n();
  return (
    <form action={`/${locale}/books`} role="search" className="flex h-12 min-w-0 flex-1 overflow-hidden rounded-xl bg-white text-ink focus-within:ring-4 focus-within:ring-meskel">
      <select name="cat" aria-label={t.browse.category} className="hidden max-w-44 border-r border-line bg-cotton px-3 text-sm outline-none md:block">
        <option value="">{t.browse.all}</option>
        {cats.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
      </select>
      <input name="q" type="search" aria-label={t.nav.search} placeholder={t.nav.search} className="min-w-0 flex-1 px-4 text-base outline-none" />
      <button aria-label={t.nav.search} className="grid w-13 place-items-center bg-meskel transition-colors hover:bg-[#ffc936]"><Icon name="search" /></button>
    </form>
  );
}

export function Header({ cats, user }: { cats: Cat[]; user: { name: string; admin: boolean; seller: boolean } | null }) {
  const { locale, t } = useI18n();
  const path = usePathname();
  const L = (p: string) => `/${locale}${p}`;
  const link = "flex h-11 items-center gap-2 whitespace-nowrap rounded-full px-3 font-semibold hover:bg-white/10";
  return (
    <header className="sticky top-0 z-40 bg-deep text-white" style={{ viewTransitionName: "site-header" }}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:bg-meskel focus:p-3 focus:text-ink">{t.nav.skip}</a>
      <div className="wrap flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 md:flex-nowrap">
        <Link href={L("")} aria-label="Kidora Books" className="mr-auto md:mr-2"><Logo /></Link>
        <div className="order-last flex w-full md:order-none md:w-auto md:flex-1"><Search cats={cats} /></div>
        <LanguageSwitch />
        <Link href={L(user ? "/account" : "/login")} className={`${link} hidden md:flex`}><Icon name="user" /><span className="hidden max-w-28 truncate lg:inline">{user ? user.name.split(" ")[0] : t.nav.signIn}</span></Link>
        <CartButton />
      </div>
      <nav aria-label={t.browse.category} className="bg-green">
        <div className="wrap flex gap-1 overflow-x-auto text-[15px] [scrollbar-width:none]">
          {[
            [L("/books"), t.browse.title], ...cats.map((c) => [L(`/books?cat=${c.slug}`), c.name]),
            [L("/sell"), t.nav.sell], [L("/track"), t.nav.track],
            ...(user?.seller ? [[L("/seller"), t.nav.sellerHub]] : []), ...(user?.admin ? [[L("/admin"), t.nav.admin]] : []),
          ].map(([href, label]) => (
            <Link key={href} href={href!} prefetch={false} aria-current={path === href ? "page" : undefined} className="whitespace-nowrap rounded-full px-3 py-2 font-medium hover:bg-white/15 aria-[current]:bg-white/20">{label}</Link>
          ))}
        </div>
      </nav>
    </header>
  );
}

/** Thumb-reach navigation on phones. Hidden during checkout so nothing competes with paying. */
export function BottomNav({ signedIn }: { signedIn: boolean }) {
  const { locale, t } = useI18n();
  const path = usePathname();
  const { count, ready, setOpen } = useCart();
  if (/^\/(am|en)\/checkout/.test(path)) return null;
  const item = "relative flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-semibold text-soft aria-[current]:text-green active:scale-90 transition-transform";
  const links: [string, IconName, string][] = [["", "home", t.nav.home], ["/books", "books", t.nav.browse], ["/sell", "store", t.nav.sell], [signedIn ? "/account" : "/track", "truck", t.track.mine]];
  const node = ([p, icon, label]: [string, IconName, string]) => <Link key={p} href={`/${locale}${p}`} aria-current={path === `/${locale}${p}` ? "page" : undefined} className={item}><Icon name={icon} />{label}</Link>;
  return (
    <nav aria-label={t.nav.main} className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden" style={{ viewTransitionName: "bottom-nav" }}>
      {links.slice(0, 2).map(node)}
      <button type="button" onClick={() => setOpen(true)} className={item}><Icon name="cart" />{ready && count > 0 && <span key={count} className="pop absolute left-1/2 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-madder px-1 text-xs text-white">{count}</span>}{t.nav.cart}</button>
      {links.slice(2).map(node)}
    </nav>
  );
}

/** Locks page scroll while a dialog is open. */
export function useScrollLock(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = old; };
  }, [on]);
}
