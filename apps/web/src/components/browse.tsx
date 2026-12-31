"use client";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { SORTS, type BrowseData, type BookCardData, type Filters, fmt, formatMoney } from "@kidora/shared";
import { BookCard } from "./book-card";
import { useI18n } from "./i18n";
import { Icon } from "./icons";
import { Sheet } from "./sheet";
import { Stars } from "./stars";

type Facets = BrowseData["facets"] & { cats: { slug: string; name: string }[] };
type Props = { filters: Filters; facets: Facets; prices: number[]; books: BookCardData[]; total: number; pageSize: number };

function PriceRange({ facets, prices, min, max, onCommit }: { facets: Facets; prices: number[]; min: number | null; max: number | null; onCommit: (lo: number | null, hi: number | null) => void }) {
  const { t, locale } = useI18n();
  const step = 10, lo = Math.floor(facets.lo / step) * step, hi = Math.max(lo + step, Math.ceil(facets.hi / step) * step);
  // Prices bunch up at the low end, so the slider moves along a square curve.
  const toPos = (v: number) => Math.sqrt((v - lo) / (hi - lo)) * 100;
  const toVal = (p: number) => Math.round((lo + (p / 100) ** 2 * (hi - lo)) / step) * step;
  const [a, setA] = useState(toPos(Math.max(lo, min ?? lo))), [b, setB] = useState(toPos(Math.min(hi, max ?? hi)));
  useEffect(() => { setA(toPos(Math.max(lo, min ?? lo))); setB(toPos(Math.min(hi, max ?? hi))); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [min, max, lo, hi]);
  const bars = useMemo(() => { const n = Array<number>(20).fill(0); for (const p of prices) n[Math.min(19, Math.max(0, Math.floor(toPos(p) / 5)))]!++; return n; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [prices, lo, hi]);
  const top = Math.max(1, ...bars);
  const commit = () => { const x = toVal(a), y = toVal(b); onCommit(x <= lo ? null : x, y >= hi ? null : y); };
  const props = { type: "range", min: 0, max: 100, step: 0.5, onPointerUp: commit, onKeyUp: commit, onBlur: commit } as const;
  return (
    <div>
      <div className="flex h-14 items-end gap-0.5 px-3" aria-hidden>
        {bars.map((n, i) => <div key={i} className={`flex-1 rounded-t-sm transition-[height,background-color] duration-300 ${i * 5 + 5 > a && i * 5 < b ? "bg-purple" : "bg-line"}`} style={{ height: `${n ? 12 + (n / top) * 88 : 4}%` }} />)}
      </div>
      <div className="dual-range">
        <div className="absolute inset-x-3 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-line"><div className="stitch absolute h-full" style={{ left: `${a}%`, right: `${100 - b}%` }} /></div>
        <input {...props} value={a} onChange={(e) => setA(Math.min(Number(e.target.value), b - 2))} aria-label={t.browse.min} aria-valuetext={formatMoney(toVal(a) * 100, "ETB", locale)} />
        <input {...props} value={b} onChange={(e) => setB(Math.max(Number(e.target.value), a + 2))} aria-label={t.browse.max} aria-valuetext={formatMoney(toVal(b) * 100, "ETB", locale)} />
      </div>
      <p className="flex justify-between text-sm font-semibold tabular-nums"><span>{formatMoney(toVal(a) * 100, "ETB", locale)}</span><span>{formatMoney(toVal(b) * 100, "ETB", locale)}</span></p>
    </div>
  );
}

export function Browse({ filters: f, facets, prices, books, total, pageSize }: Props) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [sheet, setSheet] = useState(false);
  const langs = t.langs as Record<string, string>;

  const go = (patch: Partial<Filters>) => {
    const n = { ...f, page: 1, ...patch }, q = new URLSearchParams();
    if (n.q) q.set("q", n.q);
    if (n.languages.length) q.set("lang", n.languages.join(","));
    if (n.conditions.length) q.set("cond", n.conditions.join(","));
    if (n.category) q.set("cat", n.category);
    if (n.min !== null) q.set("min", String(n.min));
    if (n.max !== null) q.set("max", String(n.max));
    if (n.rating !== null) q.set("rating", String(n.rating));
    if (n.sort !== "newest") q.set("sort", n.sort);
    if (n.page > 1) q.set("page", String(n.page));
    start(() => router.replace(`/${locale}/books${q.size ? `?${q}` : ""}`, { scroll: "page" in patch }));
  };
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const chips: { key: string; label: string; off: () => void }[] = [
    ...(f.q ? [{ key: "q", label: `“${f.q}”`, off: () => go({ q: "" }) }] : []),
    ...f.languages.map((l) => ({ key: l, label: langs[l] ?? l, off: () => go({ languages: toggle(f.languages, l) }) })),
    ...f.conditions.map((c) => ({ key: c, label: t.cond[c], off: () => go({ conditions: toggle(f.conditions, c) }) })),
    ...(f.category ? [{ key: "cat", label: facets.cats.find((c) => c.slug === f.category)?.name ?? f.category, off: () => go({ category: "" }) }] : []),
    ...(f.min !== null || f.max !== null ? [{ key: "price", label: `${f.min ?? facets.lo}–${f.max ?? facets.hi}`, off: () => go({ min: null, max: null }) }] : []),
    ...(f.rating ? [{ key: "rating", label: fmt(t.browse.ratingUp, { n: f.rating }), off: () => go({ rating: null }) }] : []),
  ];
  const pill = (on: boolean) => `min-h-11 rounded-full border-2 px-4 text-sm font-semibold transition active:scale-95 ${on ? "border-purple bg-purple text-white" : "border-line bg-white hover:border-ink"}`;
  const legend = "mb-2 font-display text-lg font-bold";
  const count = total === 1 ? t.browse.one : fmt(t.browse.results, { n: total });

  const panel = (
    <div className="grid gap-7">
      <fieldset><legend className={legend}>{t.browse.language}</legend><div className="flex flex-wrap gap-2">{facets.langs.map((l) => <button key={l.code} type="button" aria-pressed={f.languages.includes(l.code)} onClick={() => go({ languages: toggle(f.languages, l.code) })} className={pill(f.languages.includes(l.code))}>{langs[l.code] ?? l.code} <span className="opacity-75">{l.n}</span></button>)}</div></fieldset>
      <fieldset><legend className={legend}>{t.browse.condition}</legend><div className="flex flex-wrap gap-2">{(["new", "used", "rare"] as const).map((c) => <button key={c} type="button" aria-pressed={f.conditions.includes(c)} onClick={() => go({ conditions: toggle(f.conditions, c) })} className={pill(f.conditions.includes(c))}>{t.cond[c]}</button>)}</div></fieldset>
      <fieldset><legend className={legend}>{t.browse.price}</legend><PriceRange facets={facets} prices={prices} min={f.min} max={f.max} onCommit={(min, max) => { if (min !== f.min || max !== f.max) go({ min, max }); }} /></fieldset>
      <fieldset><legend className={legend}>{t.browse.ratingLabel}</legend><div className="grid gap-1">{[4, 3, 2].map((n) => <button key={n} type="button" aria-pressed={f.rating === n} onClick={() => go({ rating: f.rating === n ? null : n })} className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold transition active:scale-[.98] ${f.rating === n ? "bg-purple/10 text-purple" : "hover:bg-cotton"}`}><Stars sum={n} count={1} bare className="text-lg" />{fmt(t.browse.ratingUp, { n })}</button>)}</div></fieldset>
      <fieldset><legend className={legend}>{t.browse.category}</legend><div className="flex flex-wrap gap-2">{facets.cats.map((c) => <button key={c.slug} type="button" aria-pressed={f.category === c.slug} onClick={() => go({ category: f.category === c.slug ? "" : c.slug })} className={pill(f.category === c.slug)}>{c.name}</button>)}</div></fieldset>
    </div>
  );
  const pages = Math.ceil(total / pageSize);

  return (
    <div className="wrap grid grid-cols-1 gap-8 pt-6 lg:grid-cols-[280px_minmax(0,1fr)]">
      <aside className="hidden lg:block"><div className="sticky top-36 max-h-[calc(100vh-10rem)] overflow-y-auto pb-6 pr-2">{panel}</div></aside>
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl sm:text-3xl">{t.browse.title}</h1>
          <p key={total} className="swap text-soft" role="status">{count}</p>
          <div className="ml-auto flex gap-2">
            <button type="button" onClick={() => setSheet(true)} className="btn-line btn-sm lg:hidden"><Icon name="filter" className="size-5" />{t.browse.filters}</button>
            <select aria-label={t.browse.sort} value={f.sort} onChange={(e) => go({ sort: e.target.value as Filters["sort"] })} className="min-h-10 rounded-full border border-ink/25 bg-white px-3 text-sm font-semibold">
              {SORTS.map((s) => <option key={s} value={s}>{t.browse[s]}</option>)}
            </select>
          </div>
        </div>
        <ul className="mt-3 flex min-h-11 flex-wrap items-center gap-2">
          <AnimatePresence initial={false} mode="popLayout">
            {chips.map((c) => <m.li key={c.key} layout initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}><button type="button" onClick={c.off} aria-label={`${t.cart.remove}: ${c.label}`} className="flex min-h-10 items-center gap-1.5 rounded-full bg-cotton pl-4 pr-3 text-sm font-semibold hover:bg-line">{c.label}<Icon name="close" className="size-4" /></button></m.li>)}
            {chips.length > 1 && <m.li key="clear" layout><button type="button" onClick={() => go({ q: "", languages: [], conditions: [], category: "", min: null, max: null, rating: null })} className="px-2 text-sm font-semibold text-purple underline underline-offset-4">{t.browse.clear}</button></m.li>}
          </AnimatePresence>
        </ul>
        <div className={`mb-4 h-1 overflow-hidden rounded-full transition-opacity ${pending ? "opacity-100" : "opacity-0"}`} aria-hidden><div className="stitch h-full w-full animate-pulse" /></div>

        {books.length ? (
          <ul className={`grid grid-cols-2 gap-x-4 gap-y-9 transition-opacity duration-200 sm:grid-cols-3 sm:gap-x-6 xl:grid-cols-4 2xl:grid-cols-5 ${pending ? "opacity-60" : ""}`} aria-busy={pending}>
            <AnimatePresence initial={false} mode="popLayout">
              {books.map((b) => <m.li key={b.id} layout="position" initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }}><BookCard book={b} /></m.li>)}
            </AnimatePresence>
          </ul>
        ) : (
          <div className="swap rounded-3xl bg-cotton px-6 py-16 text-center">
            <h2 className="text-2xl">{t.browse.emptyTitle}</h2><p className="mt-2 text-soft">{t.browse.emptyBody}</p>
            <button type="button" className="btn-deep mt-6" onClick={() => go({ q: "", languages: [], conditions: [], category: "", min: null, max: null, rating: null })}>{t.browse.clear}</button>
          </div>
        )}
        {pages > 1 && (
          <nav aria-label={t.browse.title} className="mt-12 flex items-center justify-center gap-4">
            <button type="button" className="btn-line" disabled={f.page <= 1} onClick={() => go({ page: f.page - 1 })}>{t.browse.prev}</button>
            <span className="font-semibold tabular-nums">{f.page} / {pages}</span>
            <button type="button" className="btn-line" disabled={f.page >= pages} onClick={() => go({ page: f.page + 1 })}>{t.browse.next}</button>
          </nav>
        )}
      </div>
      <Sheet open={sheet} onClose={() => setSheet(false)} title={t.browse.filters} closeLabel={t.browse.close}>
        <div className="flex-1 overflow-y-auto p-5">{panel}</div>
        <div className="border-t border-line p-4"><button type="button" onClick={() => setSheet(false)} className="btn-main w-full">{total === 1 ? t.browse.one : fmt(t.browse.show, { n: total })}</button></div>
      </Sheet>
    </div>
  );
}
