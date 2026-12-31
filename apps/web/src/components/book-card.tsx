"use client";
import Link from "next/link";
import { useRef, ViewTransition } from "react";
import { type BookCardData, fmt, formatMoney } from "@kidora/shared";
import { CONDITION_STYLE } from "@/lib/condition-style";
import { Book3D } from "./cover";
import { flyToCart, useCart } from "./cart";
import { useI18n } from "./i18n";
import { Icon } from "./icons";
import { SaveHeart } from "./saved";
import { Stars } from "./stars";

export function BookCard({ book, morph = true, rank }: { book: BookCardData; /** false when the same book is already on the page */ morph?: boolean; rank?: number }) {
  const { t, locale } = useI18n();
  const cart = useCart();
  const ref = useRef<HTMLDivElement>(null);
  const line = cart.lines.find((l) => l.book.id === book.id);
  const full = !!line && line.quantity >= book.stock;
  const tilt = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 16}deg`);
    e.currentTarget.style.setProperty("--rx", `${(0.5 - (e.clientY - r.top) / r.height) * 12}deg`);
  };
  const cover = <div ref={ref}><Book3D book={book} inside={book.titleAlt ?? book.author} /></div>;
  return (
    <article className="group relative flex h-full flex-col">
      <Link href={`/${locale}/books/${encodeURIComponent(book.slug)}`} prefetch={false} onPointerMove={tilt} className="book-link block">
        {rank && <><span className="sr-only">{fmt(t.home.rank, { n: rank })}</span><span aria-hidden className="rank absolute right-[calc(100%-.6rem)] top-28 select-none tabular-nums sm:top-40">{rank}</span></>}
        {morph ? <ViewTransition name={`book-${book.id}`} share="book-morph">{cover}</ViewTransition> : cover}
        <h3 lang={book.language} className="mt-3 line-clamp-2 text-base font-semibold leading-snug group-hover:text-purple">{book.title}</h3>
      </Link>
      {/* Over the cover, but outside its link: a button can't live inside one. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 aspect-2/3"><SaveHeart id={book.id} title={book.title} className="pointer-events-auto absolute bottom-2 right-2" /></div>
      <p className="line-clamp-1 text-sm text-soft">{book.author}</p>
      {book.ratingCount > 0 && <Stars sum={book.ratingSum} count={book.ratingCount} className="mt-0.5 text-sm" />}
      <div className="mt-1 flex flex-wrap items-center gap-x-2">
        <span className={`tag ${CONDITION_STYLE[book.condition]}`}>{t.cond[book.condition]}</span>
        {book.stock === 1 && <span className="text-sm font-semibold text-rose">{t.book.lastOne}</span>}
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 pt-2">
        <span className="font-display text-lg font-bold">{formatMoney(book.price, book.currency, locale)}</span>
        <button type="button" disabled={full} aria-label={`${line ? t.book.added : t.book.add}: ${book.title}`}
          onClick={() => { cart.add(book); flyToCart(ref.current?.querySelector(".cover") ?? null); }}
          className={`grid size-11 place-items-center rounded-full transition active:scale-90 ${line ? "bg-deep text-white" : "bg-purple text-white hover:rotate-90 hover:bg-deep"}`}>
          <Icon key={line ? "y" : "n"} name={line ? "check" : "plus"} className="pop size-5" />
        </button>
      </div>
    </article>
  );
}
