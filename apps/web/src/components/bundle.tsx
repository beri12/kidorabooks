"use client";
import Link from "next/link";
import { Fragment, useState } from "react";
import { fmt, formatMoney, type BookCardData } from "@kidora/shared";
import { useCart } from "./cart";
import { Cover } from "./cover";
import { useI18n } from "./i18n";
import { Icon } from "./icons";
import { RollingMoney } from "./motion";

/** This book and the ones most often in the same orders. Untick any, then add the rest at once. */
export function Bundle({ books }: { books: BookCardData[] }) {
  const { t, locale } = useI18n();
  const cart = useCart();
  const [off, setOff] = useState<string[]>([]);
  const chosen = books.filter((b) => !off.includes(b.id));
  const flip = (id: string) => setOff((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  return (
    <section className="rise rounded-3xl bg-cotton p-5 sm:p-8">
      <h2 className="mb-5 text-xl sm:text-2xl">{t.book.together}</h2>
      <div className="flex flex-wrap items-center gap-x-10 gap-y-6">
        <div className="flex items-center gap-2 sm:gap-4">
          {books.map((b, i) => (
            <Fragment key={b.id}>
              {i > 0 && <Icon name="plus" className="size-5 text-soft" />}
              <Cover book={b} className={`w-20 transition duration-500 ease-(--ease-spring) sm:w-28 ${off.includes(b.id) ? "scale-90 opacity-35 grayscale" : "shadow-lg shadow-ink/25"}`} />
            </Fragment>
          ))}
        </div>
        <div className="min-w-0 flex-1 basis-72">
          <ul className="grid gap-1">
            {books.map((b, i) => (
              <li key={b.id} className="flex items-center gap-3">
                <input type="checkbox" checked={!off.includes(b.id)} onChange={() => flip(b.id)} aria-label={fmt(t.book.include, { b: b.title })} className="size-6 shrink-0 accent-purple" />
                {i ? <Link prefetch={false} href={`/${locale}/books/${encodeURIComponent(b.slug)}`} lang={b.language} className="min-h-10 min-w-0 flex-1 truncate py-2 underline-offset-4 hover:underline">{b.title}</Link> : <strong lang={b.language} className="min-h-10 min-w-0 flex-1 truncate py-2">{b.title}</strong>}
                <span className="font-semibold">{formatMoney(b.price, b.currency, locale)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-line pt-4">
            <RollingMoney value={chosen.reduce((n, b) => n + b.price, 0)} className="font-display text-3xl font-bold" />
            <button type="button" className="btn-main" disabled={!chosen.length} onClick={() => { for (const b of chosen) cart.add(b); cart.setOpen(true); }}>{chosen.length === 1 ? t.book.togetherOne : fmt(t.book.togetherAdd, { n: chosen.length })}</button>
          </div>
        </div>
      </div>
    </section>
  );
}
