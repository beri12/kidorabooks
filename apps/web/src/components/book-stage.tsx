"use client";
import { useRef, useState, ViewTransition } from "react";
import { type BookCardData, fmt, formatMoney } from "@kidora/shared";
import { coverStyle, hashSeed, weavePaths } from "@/lib/tibeb";
import { flyToCart, useCart } from "./cart";
import { Cover } from "./cover";
import { useI18n } from "./i18n";
import { useRouter } from "next/navigation";
import { Icon } from "./icons";
import { SaveHeart } from "./saved";

/** The book as an object: drag to turn it, or use the button to see the back. */
export function BookStage({ book, back }: { book: BookCardData; back: string }) {
  const { t } = useI18n();
  const [angle, setAngle] = useState(-18);
  const drag = useRef<{ x: number; a: number } | null>(null);
  const [live, setLive] = useState(false);
  const seed = hashSeed(book.title), c = coverStyle(seed), depth = 34;
  return (
    <div className="grid content-center self-start justify-items-center rounded-3xl bg-cotton py-10">
      <div className="w-52 touch-pan-y select-none sm:w-64" style={{ perspective: 1300, cursor: live ? "grabbing" : "grab" }}
        onPointerDown={(e) => { drag.current = { x: e.clientX, a: angle }; setLive(true); e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (drag.current) setAngle(drag.current.a + (e.clientX - drag.current.x) * 0.7); }}
        onPointerUp={() => { drag.current = null; setLive(false); }} onPointerCancel={() => { drag.current = null; setLive(false); }}>
        <ViewTransition name={`book-${book.id}`} share="book-morph">
          <div data-cover className="relative aspect-2/3 [transform-style:preserve-3d]" style={{ transform: `rotateY(${angle}deg)`, transition: live ? "none" : "transform .8s cubic-bezier(.2,.9,.25,1)" }}>
            <div className="absolute inset-0 [backface-visibility:hidden]" style={{ transform: `translateZ(${depth / 2}px)` }}><Cover book={book} className="h-full" /></div>
            <div className="absolute inset-0 flex flex-col overflow-hidden rounded-[6px_2px_2px_6px] p-[9%] [backface-visibility:hidden]" style={{ background: c.ground, color: c.ink, transform: `rotateY(180deg) translateZ(${depth / 2}px)` }}>
              <p className="line-clamp-[9] text-sm leading-relaxed">{back}</p>
              <svg viewBox="0 0 32 9" preserveAspectRatio="none" shapeRendering="crispEdges" className="mt-auto h-12 w-full" aria-hidden>{weavePaths(32, 9, seed).map((d, i) => <path key={i} d={d} fill={c.threads[i]} />)}</svg>
            </div>
            <div className="absolute inset-y-0 left-0" style={{ width: depth, background: c.ground, filter: "brightness(.8)", transform: `translateX(${-depth / 2}px) rotateY(-90deg)` }} />
            <div className="absolute inset-y-[1%] right-0" style={{ width: depth, background: "repeating-linear-gradient(90deg,#fff 0 2px,#e2d9f3 2px 3px)", transform: `translateX(${depth / 2 - 2}px) rotateY(90deg)` }} />
          </div>
        </ViewTransition>
      </div>
      <button type="button" className="btn-line btn-sm mt-8" onClick={() => setAngle((a) => (Math.cos((a * Math.PI) / 180) > 0 ? 162 : -18))}><Icon name="flip" className="size-5" />{t.book.flip}</button>
    </div>
  );
}

export function BuyBox({ book }: { book: BookCardData }) {
  const { t, locale } = useI18n();
  const cart = useCart();
  const line = cart.lines.find((l) => l.book.id === book.id);
  const full = !!line && line.quantity >= book.stock;
  const router = useRouter();
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-4"><span className="font-display text-4xl font-extrabold">{formatMoney(book.price, book.currency, locale)}</span>
        <span className={book.stock < 4 ? "font-semibold text-rose" : "text-soft"}>{book.stock === 0 ? t.book.soldOut : book.stock === 1 ? t.book.lastOne : fmt(t.book.left, { n: book.stock })}</span></p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" disabled={!book.stock || full} className="btn-main flex-1 basis-48" onClick={() => { cart.add(book); flyToCart(document.querySelector("[data-cover] .cover")); }}>
          <span key={line?.quantity ?? 0} className="swap flex items-center gap-2"><Icon name={line ? "check" : "cart"} className="size-5" />{line ? `${t.book.added} (${line.quantity})` : t.book.add}</span>
        </button>
        <button type="button" disabled={!book.stock} className="btn-gold flex-1 basis-36 hover:bg-ink hover:text-white" onClick={() => { if (!line) cart.add(book); router.push(`/${locale}/checkout`); }}>{t.book.buyNow}</button>
        <SaveHeart id={book.id} title={book.title} label />
        {line && <button type="button" className="btn-line swap" onClick={() => cart.setOpen(true)}>{t.book.viewCart}</button>}
      </div>
    </div>
  );
}
