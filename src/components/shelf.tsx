"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import type { BookCardData } from "@/lib/catalog";
import { formatMoney } from "@/lib/money";
import { coverStyle, hashSeed, weavePaths } from "@/lib/tibeb";
import { flyToCart, useCart } from "./cart";
import { Cover } from "./cover";
import { useI18n } from "./i18n";

function Spine({ book }: { book: BookCardData }) {
  const seed = hashSeed(book.title), c = coverStyle(seed);
  return (
    <span className="vol-spine flex flex-col items-center" style={{ background: c.ground, color: c.ink }}>
      <svg viewBox="0 0 12 9" preserveAspectRatio="none" shapeRendering="crispEdges" className="h-9 w-full shrink-0">{weavePaths(12, 9, seed).map((d, i) => <path key={i} d={d} fill={c.threads[i]} />)}</svg>
      <span lang={book.language} className="min-h-0 flex-1 truncate py-2 font-display text-[15px] font-bold leading-none [writing-mode:vertical-rl]">{book.title}</span>
      <span className="mb-2 size-2 rotate-45" style={{ background: c.threads[0] }} />
    </span>
  );
}

/** The signature: a real shelf of what's on sale now. Tap a spine and the book turns to face you. */
export function Shelf({ books }: { books: BookCardData[] }) {
  const { t, locale } = useI18n();
  const cart = useCart();
  const [open, setOpen] = useState(Math.min(2, books.length - 1));
  const row = useRef<HTMLDivElement>(null);
  const book = books[open];
  if (!book) return null;
  const pull = (i: number) => {
    setOpen(i);
    const el = row.current, vol = el?.children[i] as HTMLElement | undefined;
    if (el && vol) el.scrollTo({ left: vol.offsetLeft - el.clientWidth / 2 + 94, behavior: "smooth" });
  };
  return (
    <div>
      <div ref={row} className="shelf" role="group" aria-label={t.home.shelfLabel}
        onKeyDown={(e) => {
          const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (!d) return;
          e.preventDefault();
          const n = (open + d + books.length) % books.length;
          pull(n);
          (row.current?.children[n] as HTMLElement | undefined)?.focus({ preventScroll: true });
        }}>
        {books.map((b, i) => {
          const s = hashSeed(b.title);
          return (
            <button key={b.id} type="button" aria-pressed={i === open} aria-label={`${b.title}, ${b.author}`} onClick={() => pull(i)}
              className={`vol ${i === open ? "is-open" : ""}`} style={{ "--w": `${40 + (s % 5) * 6}px`, "--h": `${232 + ((s >>> 4) % 5) * 12}px`, "--i": i } as React.CSSProperties}>
              <span className="vol-box"><Spine book={b} /><span className="vol-cover"><Cover book={b} /></span></span>
            </button>
          );
        })}
      </div>
      <div className="h-4 bg-meskel shadow-[inset_0_-5px_0_rgb(0_0_0/.18)]" />
      <div className="wrap flex min-h-28 flex-wrap items-center gap-x-6 gap-y-3 py-4">
        <div key={book.id} className="swap min-w-0 flex-1 basis-64" aria-live="polite">
          <p lang={book.language} className="truncate font-display text-xl font-bold">{book.title}</p>
          <p className="text-white/85">{book.author} · {t.cond[book.condition]} · <strong className="text-meskel">{formatMoney(book.price, book.currency, locale)}</strong></p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn-main btn-sm" onClick={() => { cart.add(book); flyToCart(row.current?.children[open]?.querySelector(".cover") ?? null); }}>{t.book.add}</button>
          <Link prefetch={false} href={`/${locale}/books/${encodeURIComponent(book.slug)}`} className="btn btn-sm border border-white/40 text-white hover:bg-white/10">{t.home.openBook}</Link>
        </div>
      </div>
    </div>
  );
}
