"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { fmt, formatMoney, type Suggestion } from "@kidora/shared";
import { Cover } from "./cover";
import { useI18n } from "./i18n";
import { Icon } from "./icons";

/** Suggests books while you type. Without JavaScript it is still a working search form. */
export function Search({ cats }: { cats: { slug: string; name: string }[] }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const box = useRef<HTMLFormElement>(null);
  const [q, setQ] = useState(""), [open, setOpen] = useState(false), [at, setAt] = useState(-1);
  const [found, setFound] = useState<{ q: string; books: Suggestion[] } | null>(null);
  const text = q.trim();

  useEffect(() => {
    if (text.length < 2) return setFound(null);
    const stop = new AbortController();
    const wait = setTimeout(async () => {
      try {
        const r = await fetch(`/api/books/suggest?q=${encodeURIComponent(text)}`, { signal: stop.signal });
        if (r.ok) { setFound({ q: text, books: await r.json() }); setAt(-1); }
      } catch { /* offline or typed on: the form still submits */ }
    }, 140);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [text]);

  const show = open && text.length > 1 && found !== null, books = found?.books ?? [];
  const all = `/${locale}/books?q=${encodeURIComponent(text)}`, last = books.length; // the row after the books is "see all"
  const close = () => { setOpen(false); setAt(-1); };
  const go = (href: string) => { close(); router.push(href); };
  const row = (i: number) => `flex items-center gap-3 px-4 py-2 ${i === at ? "bg-purple/10" : "hover:bg-cotton"}`;

  return (
    <form ref={box} action={`/${locale}/books`} role="search" className="relative flex h-12 min-w-0 flex-1 rounded-xl bg-white text-ink focus-within:ring-4 focus-within:ring-gold"
      onSubmit={(e) => { close(); if (at >= 0) { e.preventDefault(); go(at < last ? `/${locale}/books/${encodeURIComponent(books[at]!.slug)}` : all); } }}
      onBlur={(e) => { if (!box.current?.contains(e.relatedTarget)) close(); }}>
      <select name="cat" aria-label={t.browse.category} className="hidden max-w-44 rounded-l-xl border-r border-line bg-cotton px-3 text-sm outline-none md:block">
        <option value="">{t.browse.all}</option>
        {cats.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
      </select>
      <input name="q" type="search" value={q} aria-label={t.nav.search} placeholder={t.nav.search} autoComplete="off" className="min-w-0 flex-1 rounded-l-xl bg-transparent px-4 text-base outline-none"
        role="combobox" aria-expanded={show} aria-controls="suggestions" aria-autocomplete="list" aria-activedescendant={show && at >= 0 ? `s${at}` : undefined}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") return close();
          if (!show || (e.key !== "ArrowDown" && e.key !== "ArrowUp") || !books.length) return;
          e.preventDefault();
          setAt((i) => { const n = i + (e.key === "ArrowDown" ? 1 : -1); return n > last ? -1 : n < -1 ? last : n; });
        }} />
      <button aria-label={t.nav.search} className="grid w-13 place-items-center rounded-r-xl bg-gold transition-colors hover:bg-ink hover:text-white"><Icon name="search" /></button>
      {show && (
        <div className="swap absolute inset-x-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-2xl border border-line bg-white shadow-2xl shadow-ink/30">
          {books.length ? (
            <ul id="suggestions" role="listbox" aria-label={t.search.list} className="py-2">
              {books.map((b, i) => (
                <li key={b.id} id={`s${i}`} role="option" aria-selected={i === at}>
                  <Link tabIndex={-1} prefetch={false} href={`/${locale}/books/${encodeURIComponent(b.slug)}`} onClick={close} onMouseDown={(e) => e.preventDefault()} className={`swap ${row(i)}`} style={{ animationDelay: `${i * 30}ms`, animationFillMode: "backwards" }}>
                    <Cover book={b} className="w-9 shrink-0" />
                    <span className="min-w-0 flex-1"><span lang={b.language} className="block truncate font-semibold">{b.title}</span><span className="block truncate text-sm text-soft">{b.author}</span></span>
                    <span className="font-semibold">{formatMoney(b.price, b.currency, locale)}</span>
                  </Link>
                </li>
              ))}
              <li id={`s${last}`} role="option" aria-selected={at === last}><Link tabIndex={-1} prefetch={false} href={all} onClick={close} onMouseDown={(e) => e.preventDefault()} className={`font-semibold text-purple ${row(last)}`}>{fmt(t.search.all, { q: text })}</Link></li>
            </ul>
          ) : <p className="px-4 py-4 text-soft" role="status">{t.search.none}</p>}
        </div>
      )}
    </form>
  );
}
