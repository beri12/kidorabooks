"use client";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useState } from "react";
import { fmt, formatDate, type BookData } from "@kidora/shared";
import { deleteReview, postReview } from "@/app/actions/shop";
import { ActionForm } from "./form";
import { useI18n } from "./i18n";
import { Icon } from "./icons";
import { Stars } from "./stars";

export function Reviews({ data, staff }: { data: Pick<BookData, "book" | "reviews" | "stars" | "canReview">; staff: boolean }) {
  const { t, locale } = useI18n();
  const [only, setOnly] = useState<number | null>(null);
  const { book, reviews, stars, canReview } = data, total = book.ratingCount, mine = reviews.find((r) => r.mine);
  const starText = (n: number) => (n === 1 ? t.reviews.oneStar : fmt(t.reviews.stars, { n }));
  const shown = only ? reviews.filter((r) => r.rating === only) : reviews;
  return (
    <section id="reviews" className="grid scroll-mt-36 gap-8 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-14">
      <div>
        <h2 className="text-2xl">{t.reviews.title}</h2>
        {total > 0 ? (
          <>
            <p className="mt-3 flex items-center gap-3"><span className="font-display text-5xl font-extrabold">{(book.ratingSum / total).toFixed(1)}</span><Stars sum={book.ratingSum} count={total} bare className="text-2xl" /></p>
            <p className="mt-1 text-soft">{total === 1 ? t.reviews.one : fmt(t.reviews.count, { n: total })}</p>
            <div className="mt-4 grid gap-1">
              {[5, 4, 3, 2, 1].map((n, i) => {
                const c = stars[n - 1]!;
                return (
                  <button key={n} type="button" disabled={!c} aria-pressed={only === n} aria-label={`${fmt(t.reviews.showOnly, { s: starText(n) })} (${c})`} onClick={() => setOnly(only === n ? null : n)}
                    className={`grid min-h-10 grid-cols-[5.5rem_1fr_2rem] items-center gap-3 rounded-lg px-2 text-left text-sm font-semibold transition-colors ${only === n ? "bg-purple/10 text-purple" : c ? "hover:bg-cotton" : "text-soft"}`}>
                    <span>{starText(n)}</span>
                    <span className="h-3.5 overflow-hidden rounded-full bg-line"><span className="grow block h-full rounded-full bg-purple" style={{ width: `${(c / total) * 100}%`, "--i": i } as React.CSSProperties} /></span>
                    <span className="text-right tabular-nums">{c}</span>
                  </button>
                );
              })}
            </div>
            {only && <button type="button" onClick={() => setOnly(null)} className="swap mt-2 min-h-10 px-2 text-sm font-semibold text-purple underline underline-offset-4">{t.reviews.all}</button>}
          </>
        ) : <p className="mt-3 text-soft">{t.reviews.none}</p>}
        {!canReview && <p className="mt-4 text-sm text-soft">{t.reviews.who}</p>}
      </div>
      <div className="grid content-start gap-6">
        {canReview && (
          <div className="rounded-3xl bg-cotton p-5 sm:p-6">
            <ActionForm action={postReview} submit={mine ? t.reviews.update : t.reviews.post} className="grid justify-items-start gap-4" success={t.reviews.posted}>
              <input type="hidden" name="id" value={book.id} />
              <fieldset><legend className="font-display text-xl font-bold">{mine ? t.reviews.edit : t.reviews.write}</legend>
                <div className="star-pick -ml-1 mt-2 flex">{[1, 2, 3, 4, 5].map((n) => <label key={n}><input type="radio" name="rating" value={n} required defaultChecked={mine?.rating === n} className="sr-only" /><span aria-hidden>★</span><span className="sr-only">{starText(n)}</span></label>)}</div></fieldset>
              <label className="w-full"><span className="label">{t.reviews.body}</span><textarea name="body" rows={3} maxLength={2000} defaultValue={mine?.body} className="field" /></label>
            </ActionForm>
          </div>
        )}
        <ul className="divide-y divide-line">
          <AnimatePresence initial={false} mode="popLayout">
            {shown.map((r) => (
              <m.li key={r.id} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }} className="py-5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="grid size-10 place-items-center rounded-full bg-purple font-display font-bold text-white" aria-hidden>{[...r.name][0]}</span><strong>{r.name}</strong><span className="flex items-center gap-1 text-sm font-semibold text-purple"><Icon name="check" className="size-4" />{t.reviews.verified}</span><time dateTime={r.createdAt} className="ml-auto text-sm text-soft">{formatDate(r.createdAt, locale)}</time></div>
                <span className="mt-2 block"><Stars sum={r.rating} count={1} bare className="text-lg" /><span className="sr-only">{fmt(t.reviews.outOf, { n: r.rating })}</span></span>
                {r.body && <p className="mt-1 max-w-prose whitespace-pre-line">{r.body}</p>}
                {(r.mine || staff) && <ActionForm action={deleteReview} submit={t.reviews.remove} submitClass="mt-2 min-h-10 text-sm font-semibold text-rose underline underline-offset-4" confirm={`${t.reviews.remove}?`}><input type="hidden" name="id" value={r.id} /></ActionForm>}
              </m.li>
            ))}
          </AnimatePresence>
        </ul>
      </div>
    </section>
  );
}
