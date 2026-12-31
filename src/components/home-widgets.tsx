"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Condition } from "@/db/schema";
import { fmt, tr } from "@/i18n/config";
import { commissionAmount } from "@/lib/commission-math";
import { findRate, quoteDelivery } from "@/lib/delivery-math";
import type { DeliveryData } from "@/lib/delivery";
import { formatMoney } from "@/lib/money";
import { Cover, type CoverBook } from "./cover";
import { useI18n } from "./i18n";
import { Icon } from "./icons";
import { RollingMoney } from "./motion";

/** Drag to age a book. Explains new / used / rare better than a paragraph does. */
export function AgeSlider({ book }: { book: CoverBook }) {
  const { t, locale } = useI18n();
  const [age, setAge] = useState(48);
  const c: Condition = age < 30 ? "new" : age < 72 ? "used" : "rare";
  const text = { new: t.home.ageNew, used: t.home.ageUsed, rare: t.home.ageRare }[c];
  return (
    <div className="grid items-center gap-6 sm:grid-cols-[180px_1fr] sm:gap-8">
      <div className="relative mx-auto w-40 sm:w-full" style={{ "--age": age / 100, transform: `rotate(${(age - 50) / 14}deg)` } as React.CSSProperties}>
        <Cover book={book} className="shadow-xl shadow-ink/25" />
        <div className="aged overflow-hidden rounded-[2px_6px_6px_2px]"><div className="aged aged-tone" /><div className="aged aged-wear" /></div>
      </div>
      <div>
        <h2 className="text-2xl">{t.home.ageTitle}</h2>
        <p className="mt-1 text-soft">{t.home.ageLead}</p>
        <input type="range" min={0} max={100} value={age} onChange={(e) => setAge(Number(e.target.value))} aria-label={t.home.ageSlider} aria-valuetext={t.cond[c]} className="slider mt-4 text-green" />
        <div className="flex justify-between text-sm font-semibold" aria-hidden>{(["new", "used", "rare"] as const).map((k) => <span key={k} className={k === c ? "text-green" : "text-soft"}>{t.cond[k]}</span>)}</div>
        <p key={c} className="swap mt-3 min-h-18">{text}</p>
        <Link href={`/${locale}/books?cond=${c}`} className="btn-green btn-sm mt-2">{fmt(t.home.shopCondition, { c: t.cond[c] })}</Link>
      </div>
    </div>
  );
}

export function DeliveryEstimator({ data }: { data: DeliveryData }) {
  const { t, locale } = useI18n();
  const regions = useMemo(() => data.nodes.filter((n) => !n.parentId), [data]);
  const [region, setRegion] = useState(regions[0]?.id ?? "");
  const kids = data.nodes.filter((n) => n.parentId === region);
  const [area, setArea] = useState("");
  const id = kids.some((k) => k.id === area) ? area : kids[0]?.id ?? region;
  const rate = findRate(id, data.nodes, data.rates);
  const q = rate && quoteDelivery(rate, 0, 1);
  const far = q ? Math.min(1, q.etaMaxDays / 9) : 0;
  return (
    <div>
      <h2 className="text-2xl">{t.home.deliveryTitle}</h2>
      <p className="mt-1 text-soft">{t.home.deliveryLead}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label><span className="label">{t.checkout.region}</span><select className="field" value={region} onChange={(e) => setRegion(e.target.value)}>{regions.map((r) => <option key={r.id} value={r.id}>{tr(r.name, locale)}</option>)}</select></label>
        <label><span className="label">{t.checkout.area}</span><select className="field" value={id} onChange={(e) => setArea(e.target.value)}>{kids.map((r) => <option key={r.id} value={r.id}>{tr(r.name, locale)}</option>)}</select></label>
      </div>
      {q && (
        <div className="mt-5" aria-live="polite">
          <div className="relative h-9" aria-hidden>
            <div className="absolute inset-x-0 bottom-0 h-1.5 rounded-full bg-line" />
            <div className="stitch absolute bottom-0 left-0 h-1.5 rounded-full transition-[width] duration-700" style={{ width: `${14 + far * 80}%` }} />
            <span className="absolute bottom-1.5 -translate-x-full text-green transition-[left] duration-700" style={{ left: `${14 + far * 80}%` }}><Icon name="truck" className="size-7" /></span>
          </div>
          <p className="mt-3 flex flex-wrap items-baseline justify-between gap-2"><RollingMoney value={q.fee} className="font-display text-3xl font-bold" /><span>{fmt(t.checkout.arrives, { a: q.etaMinDays, b: q.etaMaxDays })}</span></p>
          <p className="text-soft">{q.codEnabled ? t.checkout.pay.cod : `${t.checkout.pay.cod}: ${t.checkout.noCod}`}</p>
        </div>
      )}
    </div>
  );
}

export function EarningsCalculator({ bps }: { bps: number }) {
  const { t, locale } = useI18n();
  const [birr, setBirr] = useState(600);
  const price = birr * 100, fee = commissionAmount(price, bps);
  return (
    <div>
      <h2 className="text-2xl sm:text-3xl">{t.home.sellTitle}</h2>
      <p className="mt-1 text-white/85">{t.home.sellLead}</p>
      <div className="mt-5 flex items-baseline justify-between"><span>{t.home.bookPrice}</span><span className="font-display text-xl font-bold tabular-nums">{formatMoney(price, "ETB", locale)}</span></div>
      <input type="range" min={50} max={5000} step={50} value={birr} onChange={(e) => setBirr(Number(e.target.value))} aria-label={t.home.bookPrice} aria-valuetext={formatMoney(price, "ETB", locale)} className="slider text-white/40" />
      <div className="mt-3 flex h-10 overflow-hidden rounded-lg font-bold text-ink" aria-hidden><div className="bg-meskel" style={{ width: `${100 - bps / 100}%` }} /><div className="flex-1 bg-madder" /></div>
      <dl className="mt-3 flex justify-between gap-4">
        <div><dt>{t.home.youKeep}</dt><dd className="font-display text-3xl font-bold tabular-nums text-meskel">{formatMoney(price - fee, "ETB", locale)}</dd></div>
        <div className="text-right"><dt>{fmt(t.home.ourFee, { p: bps / 100 })}</dt><dd className="font-display text-xl font-bold tabular-nums">{formatMoney(fee, "ETB", locale)}</dd></div>
      </dl>
      <Link href={`/${locale}/sell`} className="btn-main mt-5">{t.home.startSelling}</Link>
    </div>
  );
}
