"use client";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { formatMoney } from "@kidora/shared";
import { useCart, type CartLine } from "./cart";
import { Cover } from "./cover";
import { useI18n } from "./i18n";
import { Icon } from "./icons";
import { RollingMoney } from "./motion";
import { Sheet } from "./sheet";

export function CartLines({ lines }: { lines: CartLine[] }) {
  const { t, locale } = useI18n();
  const { setQuantity } = useCart();
  const btn = "grid size-10 place-items-center rounded-full border border-line transition hover:border-ink active:scale-85 disabled:opacity-30";
  return (
    <ul>
      <AnimatePresence initial={false}>
        {lines.map(({ book, quantity }) => (
          <m.li key={book.id} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0, x: 80 }} className="overflow-hidden border-b border-line">
            <div className="flex gap-4 py-4">
              <Cover book={book} className="w-16 shrink-0 self-start" />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 font-semibold leading-snug" lang={book.language}>{book.title}</p>
                <p className="text-sm text-soft">{formatMoney(book.price, book.currency, locale)} · {t.cond[book.condition]}</p>
                <div className="mt-2 flex items-center gap-1">
                  <button type="button" className={btn} onClick={() => setQuantity(book.id, quantity - 1)} aria-label={`${quantity === 1 ? t.cart.remove : t.cart.less}: ${book.title}`}><Icon name={quantity === 1 ? "close" : "minus"} className="size-4" /></button>
                  <span key={quantity} className="pop min-w-8 text-center font-bold tabular-nums" aria-live="polite">{quantity}</span>
                  <button type="button" className={btn} disabled={quantity >= book.stock} onClick={() => setQuantity(book.id, quantity + 1)} aria-label={`${t.cart.more}: ${book.title}`}><Icon name="plus" className="size-4" /></button>
                </div>
              </div>
            </div>
          </m.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

export function CartDrawer() {
  const { t, locale } = useI18n();
  const { open, setOpen, lines, subtotal } = useCart();
  const close = () => setOpen(false);
  return (
    <Sheet open={open} onClose={close} title={t.cart.title} closeLabel={t.cart.close}>
      {lines.length ? (
        <>
          <div className="flex-1 overflow-y-auto overscroll-contain px-5"><CartLines lines={lines} /></div>
          <div className="border-t border-line p-5">
            <div className="flex items-baseline justify-between"><span>{t.cart.subtotal}</span><RollingMoney value={subtotal} className="font-display text-2xl font-bold" /></div>
            <p className="hint mb-4">{t.cart.deliveryNext}</p>
            <Link href={`/${locale}/checkout`} onClick={close} className="btn-main w-full">{t.cart.checkout}</Link>
          </div>
        </>
      ) : (
        <div className="grid flex-1 place-content-center justify-items-center gap-2 p-8 text-center">
          <div className="mb-4 flex items-end gap-1" aria-hidden>{["h-24 bg-purple", "h-20 bg-gold", "h-24 bg-night rotate-[14deg] translate-x-3 origin-bottom-left"].map((c) => <span key={c} className={`w-7 rounded-sm ${c}`} />)}</div>
          <p className="font-display text-xl font-bold">{t.cart.empty}</p><p className="text-soft">{t.cart.emptyBody}</p>
          <Link href={`/${locale}/books`} onClick={close} className="btn-deep mt-4">{t.cart.browse}</Link>
        </div>
      )}
    </Sheet>
  );
}
