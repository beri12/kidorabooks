"use client";
import * as m from "motion/react-m";
import { useEffect, useState } from "react";
import { applyAsSeller, createListing } from "@/app/actions/seller";
import type { Condition, SellerType } from "@/db/schema";
import { fmt } from "@/i18n/config";
import { commissionAmount } from "@/lib/commission-math";
import { LANGUAGES } from "@/lib/languages";
import { formatMoney, parseMoney } from "@/lib/money";
import { Cover } from "./cover";
import { ActionForm, Field } from "./form";
import { useI18n } from "./i18n";
import { Icon, type IconName } from "./icons";

const TYPES: [SellerType, IconName][] = [["individual", "person"], ["bookstore", "store"], ["publisher", "press"], ["author", "pen"]];

export function SellerForm({ prior }: { prior: { type: SellerType; name: string; bio: string; licenseNumber: string | null } | null }) {
  const { t } = useI18n();
  const [type, setType] = useState<SellerType>(prior?.type ?? "individual");
  const [method, setMethod] = useState("bank");
  const needsLicense = type === "bookstore" || type === "publisher";
  return (
    <ActionForm action={applyAsSeller} submit={t.sell.submit} submitClass="btn-main w-full sm:w-auto" className="grid gap-6">
      <fieldset><legend className="label">{t.sell.who}</legend>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {TYPES.map(([k, icon]) => (
            <label key={k} className="choice !grid content-start gap-2">
              <input type="radio" name="type" value={k} checked={type === k} onChange={() => setType(k)} className="sr-only" />
              <m.span animate={type === k ? { rotate: [0, -10, 8, 0], scale: 1.08 } : { rotate: 0, scale: 1 }} transition={{ duration: 0.4 }} className={`grid size-12 place-items-center rounded-xl transition-colors ${type === k ? "bg-green text-white" : "bg-cotton"}`}><Icon name={icon} className="size-7" /></m.span>
              <span className="font-display text-lg font-bold">{t.sellerTypes[k]}</span><span className="text-sm text-soft">{t.sell.typeHint[k]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field name="name" label={t.sell.shopName} required defaultValue={prior?.name} />
      <label><span className="label">{t.sell.bio}</span><textarea name="bio" rows={3} maxLength={600} className="field" defaultValue={prior?.bio} /></label>
      <m.div initial={false} animate={{ height: needsLicense ? "auto" : 0, opacity: needsLicense ? 1 : 0 }} className="overflow-hidden px-1 -mx-1"><Field name="licenseNumber" label={t.sell.license} hint={t.sell.licenseHint} disabled={!needsLicense} required={needsLicense} defaultValue={prior?.licenseNumber ?? ""} /></m.div>
      <Field name="document" type="file" accept="image/jpeg,image/png,image/webp" label={t.sell.document} hint={t.sell.documentHint} required={!prior} />
      <fieldset className="grid gap-4 rounded-2xl bg-cotton p-5"><legend className="float-left font-display text-lg font-bold">{t.sell.payout}</legend>
        <div className="clear-both flex flex-wrap gap-2">{(["bank", "telebirr", "cbe_birr"] as const).map((k) => <label key={k} className="choice !rounded-full !px-5 !py-2.5 font-semibold"><input type="radio" name="method" value={k} checked={method === k} onChange={() => setMethod(k)} className="sr-only" />{t.sell.methods[k]}</label>)}</div>
        {method === "bank" && <Field name="bankName" label={t.sell.bank} required />}
        <Field name="accountName" label={t.sell.accountName} required /><Field name="accountNumber" label={t.sell.accountNumber} inputMode="numeric" required />
      </fieldset>
    </ActionForm>
  );
}

export function ListingForm({ cats, ratesByCat }: { cats: { id: string; name: string }[]; ratesByCat: Record<string, number> }) {
  const { t, locale } = useI18n();
  const [v, setV] = useState({ title: "", author: "", price: "", cat: "" });
  const [condition, setCondition] = useState<Condition>("used");
  const [photo, setPhoto] = useState("");
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);
  const price = parseMoney(v.price) ?? 0;
  const keep = price - commissionAmount(price, ratesByCat[v.cat] ?? ratesByCat[""] ?? 0);
  const on = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_260px]">
      <aside className="lg:order-last"><div className="sticky top-36 mx-auto w-44 lg:w-full"><p className="label">{t.form.preview}</p>
        {photo ? <div className="cover bg-cotton">{/* eslint-disable-next-line @next/next/no-img-element -- local preview */}<img src={photo} alt="" className="h-full w-full object-cover" /></div> : <Cover book={{ title: v.title || t.form.title.split(/[,፣]/)[0]!, author: v.author || t.form.author }} />}
        <p className="mt-3 font-display text-xl font-bold">{formatMoney(price, "ETB", locale)}</p>{price > 0 && <p className="font-semibold text-green">{fmt(t.form.keep, { m: formatMoney(keep, "ETB", locale) })}</p>}</div></aside>
      <ActionForm action={createListing} submit={t.form.submit} className="grid gap-5">
        <input type="hidden" name="locale" value={locale} />
        <Field name="title" label={t.form.title} required maxLength={160} onInput={(e) => on("title")({ target: e.currentTarget })} />
        <Field name="titleAlt" label={t.form.titleAlt} hint={t.form.titleAltHint} maxLength={160} />
        <div className="grid gap-5 sm:grid-cols-2"><Field name="author" label={t.form.author} required maxLength={120} onInput={(e) => on("author")({ target: e.currentTarget })} /><Field name="authorAlt" label={t.form.authorAlt} maxLength={120} />
          <label><span className="label">{t.form.language}</span><select name="language" required className="field" defaultValue="">{[<option key="" value="" disabled>{t.form.choose}</option>, ...LANGUAGES.map((l) => <option key={l} value={l}>{t.langs[l]}</option>)]}</select></label>
          <label><span className="label">{t.form.category}</span><select name="categoryId" required className="field" value={v.cat} onChange={on("cat")}><option value="" disabled>{t.form.choose}</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>
        <fieldset><legend className="label">{t.form.condition}</legend><div className="grid grid-cols-3 gap-2">{(["new", "used", "rare"] as const).map((c) => <label key={c} className="choice justify-center font-semibold"><input type="radio" name="condition" value={c} checked={condition === c} onChange={() => setCondition(c)} className="sr-only" />{t.cond[c]}</label>)}</div></fieldset>
        <label><span className="label">{t.form.conditionNote}</span><textarea name="conditionNote" rows={2} maxLength={500} className="field" required={condition !== "new"} /><span className="hint block">{t.form.conditionNoteHint}</span></label>
        <label><span className="label">{t.form.description}</span><textarea name="description" rows={4} maxLength={3000} className="field" /></label>
        <div className="grid grid-cols-2 gap-5"><Field name="price" label={t.form.price} inputMode="decimal" required onInput={(e) => on("price")({ target: e.currentTarget })} /><Field name="stock" label={t.form.stock} type="number" min={1} max={10000} defaultValue={1} required /></div>
        <div className="grid gap-5 sm:grid-cols-3"><Field name="isbn" label={t.form.isbn} /><Field name="publishedYear" label={t.form.year} type="number" min={1000} max={2100} /><Field name="pages" label={t.form.pages} type="number" min={1} /></div>
        <Field name="cover" type="file" accept="image/jpeg,image/png,image/webp" label={t.form.cover} hint={t.form.coverHint} onChange={(e) => { const f = e.target.files?.[0]; setPhoto(f ? URL.createObjectURL(f) : ""); }} />
      </ActionForm>
    </div>
  );
}
