"use client";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { refreshCart, submitOrder } from "@/app/actions/shop";
import { fmt, tr } from "@/i18n/config";
import { findRate, quoteDelivery } from "@/lib/delivery-math";
import type { DeliveryData } from "@/lib/delivery";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { foldText } from "@/lib/search";
import type { Offer } from "@/payments/registry";
import { useCart } from "./cart";
import { CartLines } from "./cart-drawer";
import { Field, PhoneField } from "./form";
import { useErrorText, useI18n } from "./i18n";
import { Icon } from "./icons";
import { RollingMoney } from "./motion";

export type Draft = { name: string; phone: string; region: string; area: string; address: string; landmark: string };
const DRAFT = "kb_checkout_v1";

function AreaPicker({ data, draft, set }: { data: DeliveryData; draft: Draft; set: (p: Partial<Draft>) => void }) {
  const { t, locale } = useI18n();
  const [q, setQ] = useState("");
  const regions = data.nodes.filter((n) => !n.parentId);
  const kids = data.nodes.filter((n) => n.parentId === draft.region);
  const needle = foldText(q);
  // Searching looks everywhere, so nobody has to know which region a town is in.
  const list = needle ? data.nodes.filter((n) => n.parentId && [n.name.en, n.name.am ?? ""].some((x) => foldText(x).includes(needle))) : kids;
  return (
    <fieldset>
      <legend className="label">{t.checkout.area}</legend>
      <div className="mb-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        {regions.map((r) => (
          <button key={r.id} type="button" aria-pressed={draft.region === r.id && !needle} onClick={() => { setQ(""); set({ region: r.id, area: "" }); }} className={`relative min-h-11 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition active:scale-95 ${draft.region === r.id && !needle ? "text-white" : "bg-cotton hover:bg-line"}`}>
            {draft.region === r.id && !needle && <m.span layoutId="region" className="absolute inset-0 rounded-full bg-green" />}<span className="relative">{tr(r.name, locale)}</span>
          </button>
        ))}
      </div>
      <input type="search" className="field mb-3" aria-label={t.checkout.findArea} placeholder={t.checkout.findArea} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto p-0.5 sm:grid-cols-3">
        {list.map((k) => (
          <label key={k.id} className="choice swap !rounded-xl !p-3 text-sm font-semibold">
            <input type="radio" name="area" className="sr-only" checked={draft.area === k.id} onChange={() => { set({ region: k.parentId!, area: k.id }); }} />
            {tr(k.name, locale)}{draft.area === k.id && <Icon name="check" className="pop ml-auto size-5 text-green" />}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Checkout({ data, offers, prefill }: { data: DeliveryData; offers: Offer[]; prefill: Partial<Draft> }) {
  const { t, locale } = useI18n();
  const cart = useCart();
  const say = useErrorText();
  const firstRegion = data.nodes.find((n) => !n.parentId)?.id ?? "";
  const [draft, setDraft] = useState<Draft>({ name: "", phone: "", region: firstRegion, area: "", address: "", landmark: "", ...prefill });
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [provider, setProvider] = useState<Offer["code"] | "">("");
  const [error, setError] = useState("");
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const key = useRef("");
  const top = useRef<HTMLDivElement>(null);
  const { sync } = cart;

  const refresh = async () => { if (sync(await refreshCart(cart.lines.map((l) => l.book.id)))) setChanged(true); };

  useEffect(() => {
    key.current = crypto.randomUUID();
    try { const s = sessionStorage.getItem(DRAFT); if (s) setDraft((d) => ({ ...d, ...JSON.parse(s) })); } catch { /* storage blocked */ }
  }, []);
  useEffect(() => { if (cart.ready) void refresh().catch(() => {}); /* once, when the cart is readable */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart.ready]);
  const set = (p: Partial<Draft>) => { setError(""); setDraft((d) => { const n = { ...d, ...p }; try { sessionStorage.setItem(DRAFT, JSON.stringify(n)); } catch { /* ignore */ } return n; }); };

  const quote = useMemo(() => {
    const rate = draft.area ? findRate(draft.area, data.nodes, data.rates) : null;
    return rate && quoteDelivery(rate, cart.subtotal, new Set(cart.lines.map((l) => l.book.sellerId)).size);
  }, [draft.area, data, cart.lines, cart.subtotal]);
  const total = cart.subtotal + (quote?.fee ?? 0);
  const canUse = (o: Offer) => o.available && (o.kind !== "on_delivery" || quote?.codEnabled !== false);
  useEffect(() => { const o = offers.find((x) => x.code === provider); if (o && !canUse(o)) setProvider(""); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [quote?.codEnabled]);

  const go = (n: number) => { setDir(n > step ? 1 : -1); setError(""); setStep(n); top.current?.scrollIntoView({ block: "start" }); };
  const next = () => {
    if (step === 0) {
      const e = draft.name.trim().length < 2 ? "name" : !normalizePhone(draft.phone) ? "phone" : !draft.area ? "locationInvalid" : draft.address.trim().length < 3 ? "address" : "";
      if (e) return setError(e);
    }
    if (step === 1 && !provider) return setError("paymentUnavailable");
    go(step + 1);
  };
  const place = async () => {
    setBusy(true); setError("");
    try {
      const r = await submitOrder({
        idempotencyKey: key.current, lines: cart.lines.map((l) => ({ listingId: l.book.id, quantity: l.quantity })), recipientName: draft.name, phone: draft.phone,
        locationId: draft.area, addressLine: draft.address, landmark: draft.landmark, provider, expectedTotal: total, locale,
      });
      if ("url" in r) { cart.clear(); window.location.assign(r.url); return; }
      setError(r.error);
      if (r.error === "priceChanged" || r.error === "outOfStock") await refresh();
    } catch { setError("generic"); /* connection dropped: the same key makes a retry safe */ }
    setBusy(false);
  };

  if (!cart.ready) return <div className="wrap min-h-96 pt-8" aria-busy />;
  if (!cart.lines.length && !busy) return (
    <div className="wrap grid justify-items-center gap-3 py-20 text-center"><h1 className="text-3xl">{t.cart.empty}</h1><p className="text-soft">{t.cart.emptyBody}</p><Link href={`/${locale}/books`} className="btn-main mt-2">{t.cart.browse}</Link></div>
  );
  const steps = [t.checkout.step1, t.checkout.step2, t.checkout.step3];
  const area = data.nodes.find((n) => n.id === draft.area);

  return (
    <div ref={top} className="wrap grid scroll-mt-36 grid-cols-1 gap-8 pb-28 pt-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:pb-0">
      <div>
        <h1 className="text-2xl sm:text-3xl">{t.checkout.title}</h1>
        <ol className="mt-4 grid grid-cols-3 text-sm font-semibold">
          {steps.map((s, i) => <li key={s} aria-current={i === step ? "step" : undefined} className={i <= step ? "text-green" : "text-soft"}><button type="button" disabled={i >= step || busy} onClick={() => go(i)} className="min-h-10 pr-2 text-left">{s}</button></li>)}
        </ol>
        <div className="h-2 rounded-full bg-cotton" aria-hidden><div className="stitch h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${((step + 1) / 3) * 100}%` }} /></div>
        {changed && <p role="status" className="swap mt-4 rounded-xl bg-meskel/25 px-4 py-3 font-semibold">{t.checkout.changed}</p>}

        <div className="overflow-x-clip pt-6">
          <AnimatePresence mode="wait" initial={false} custom={dir}>
            <m.div key={step} custom={dir} variants={{ in: (d: number) => ({ x: d * 60, opacity: 0 }), at: { x: 0, opacity: 1 }, out: (d: number) => ({ x: d * -60, opacity: 0 }) }} initial="in" animate="at" exit="out" transition={{ duration: 0.2 }}>
              {step === 0 && (
                <div className="grid grid-cols-1 gap-5">
                  <Field label={t.checkout.name} autoComplete="name" value={draft.name} onChange={(e) => set({ name: e.target.value })} />
                  <PhoneField label={t.checkout.phone} hint={t.checkout.phoneHint} value={draft.phone} onChange={(e) => set({ phone: e.target.value })} />
                  <AreaPicker data={data} draft={draft} set={set} />
                  <Field label={t.checkout.address} autoComplete="street-address" value={draft.address} onChange={(e) => set({ address: e.target.value })} />
                  <Field label={t.checkout.landmark} placeholder={t.checkout.landmarkHint} value={draft.landmark} onChange={(e) => set({ landmark: e.target.value })} />
                  <p className="text-soft">{t.checkout.noAccount}</p>
                </div>
              )}
              {step === 1 && (
                <fieldset className="grid gap-3">
                  <legend className="sr-only">{t.checkout.step2}</legend>
                  {[...offers].sort((a, b) => Number(canUse(b)) - Number(canUse(a))).map((o) => (
                    <label key={o.code} className="choice">
                      <input type="radio" name="provider" className="peer sr-only" disabled={!canUse(o)} checked={provider === o.code} onChange={() => { setProvider(o.code); setError(""); }} />
                      <span className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-ink/30 peer-checked:border-green peer-checked:bg-green">{provider === o.code && <Icon name="check" className="pop size-4 text-white" />}</span>
                      <span className="flex-1"><span className="block font-display text-lg font-bold">{t.checkout.pay[o.code]}</span><span className="block text-sm text-soft">{t.checkout.payHint[o.code]}</span></span>
                      {!canUse(o) && <span className="tag bg-white text-soft">{o.available ? t.checkout.noCod : t.checkout.notYet}</span>}
                    </label>
                  ))}
                </fieldset>
              )}
              {step === 2 && (
                <div className="grid gap-4">
                  <div className="card"><div className="flex justify-between"><p className="text-sm text-soft">{t.checkout.deliverTo}</p><button type="button" onClick={() => go(0)} className="font-semibold text-green underline underline-offset-4">{t.checkout.edit}</button></div>
                    <p className="font-semibold">{draft.name}</p><p>{formatPhone(normalizePhone(draft.phone) ?? draft.phone)}</p><p>{draft.address}{draft.landmark && ` · ${draft.landmark}`}</p><p>{area && tr(area.name, locale)}</p></div>
                  <div className="card"><div className="flex justify-between"><p className="text-sm text-soft">{t.checkout.payWith}</p><button type="button" onClick={() => go(1)} className="font-semibold text-green underline underline-offset-4">{t.checkout.edit}</button></div>
                    <p className="font-semibold">{provider && t.checkout.pay[provider]}</p></div>
                  <div className="lg:hidden"><CartLines lines={cart.lines} /></div>
                </div>
              )}
            </m.div>
          </AnimatePresence>
        </div>
        {error && <m.p role="alert" key={error} initial={{ x: 0 }} animate={{ x: [0, -8, 8, -5, 5, 0] }} transition={{ duration: 0.4 }} className="mt-5 rounded-xl bg-madder/10 px-4 py-3 font-semibold text-madder">{say(error)}</m.p>}

        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 lg:static lg:mt-6 lg:border-0 lg:px-0">
          <div className="flex items-center gap-3">
            {step > 0 && <button type="button" onClick={() => go(step - 1)} disabled={busy} className="btn-line hidden sm:inline-flex">{t.checkout.back}</button>}
            <p className="lg:hidden"><span className="block text-xs text-soft">{t.checkout.total}</span><RollingMoney value={total} className="font-display text-xl font-bold" /></p>
            {step < 2 ? <button type="button" onClick={next} className="btn-main flex-1">{t.checkout.next}<Icon name="right" className="size-5" /></button>
              : <button type="button" onClick={place} disabled={busy} aria-busy={busy} className="btn-green flex-1">{busy ? t.checkout.placing : t.checkout.place}</button>}
          </div>
        </div>
      </div>

      <aside className="hidden lg:block">
        <div className="card sticky top-36">
          <CartLines lines={cart.lines} />
          <dl className="mt-4 grid gap-2">
            <div className="flex justify-between"><dt>{t.cart.subtotal}</dt><dd><RollingMoney value={cart.subtotal} /></dd></div>
            <div className="flex justify-between"><dt>{t.checkout.delivery}</dt><dd>{quote ? quote.fee ? <RollingMoney value={quote.fee} /> : t.book.free : "–"}</dd></div>
            <div className="flex items-baseline justify-between border-t border-line pt-3"><dt className="font-semibold">{t.checkout.total}</dt><dd><RollingMoney value={total} className="font-display text-2xl font-bold" /></dd></div>
          </dl>
          {quote && <p className="mt-2 flex items-center gap-2 text-soft"><Icon name="truck" className="size-5" />{fmt(t.checkout.arrives, { a: quote.etaMinDays, b: quote.etaMaxDays })}</p>}
        </div>
      </aside>
    </div>
  );
}
