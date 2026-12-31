"use client";
import * as m from "motion/react-m";
import { useState } from "react";
import { TibebBand } from "./motion";
import { useI18n } from "./i18n";
import { Icon } from "./icons";

/** Progress drawn as stitching: each finished stage pulls the thread along. */
export function Tracker({ steps, done, label }: { steps: string[]; /** index of the current stage */ done: number; label: string }) {
  return (
    <div className="relative" role="group" aria-label={label}>
      <div className="absolute top-4 h-1.5 bg-cotton" style={{ left: `${50 / steps.length}%`, right: `${50 / steps.length}%` }} aria-hidden>
        <m.div className="stitch h-full" initial={{ width: 0 }} animate={{ width: `${(done / Math.max(1, steps.length - 1)) * 100}%` }} transition={{ duration: 0.9, ease: "easeOut" }} />
      </div>
      <ol className="relative grid" style={{ gridTemplateColumns: `repeat(${steps.length}, 1fr)` }}>
        {steps.map((s, i) => (
          <li key={s} aria-current={i === done ? "step" : undefined} className="grid justify-items-center gap-2 text-center">
            <span className={`grid size-9 place-items-center rounded-full border-4 border-white ${i <= done ? "bg-green text-white" : "bg-line"} ${i === done ? "pop ring-4 ring-meskel" : ""}`}>{i <= done && <Icon name="check" className="size-4" />}</span>
            <span className={`text-xs sm:text-sm ${i <= done ? "font-semibold" : "text-soft"}`}>{s}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Celebration({ title, lead }: { title: string; lead: string }) {
  return (
    <div className="mb-6 overflow-hidden rounded-3xl bg-deep text-white">
      <TibebBand rows={9} cell={8} seed={title} className="bg-white" />
      <m.div className="p-6 sm:p-8" initial={{ y: 20 }} animate={{ y: 0 }}><h1 className="text-3xl font-extrabold">{title}</h1><p className="mt-2 text-lg text-white/90">{lead}</p></m.div>
    </div>
  );
}

export function Copy({ value }: { value: string }) {
  const { t } = useI18n();
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className="btn-line btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(value); setOk(true); setTimeout(() => setOk(false), 1600); } catch { /* clipboard blocked: the number is on screen */ } }}>
      <span key={String(ok)} className="swap flex items-center gap-1.5"><Icon name={ok ? "check" : "copy"} className="size-4" />{ok ? t.order.copied : t.order.copy}</span>
    </button>
  );
}

/** Two steps, so a stray tap can't cancel an order. */
export function Reveal({ label, children }: { label: string; children: React.ReactNode }) {
  const [on, setOn] = useState(false);
  const { t } = useI18n();
  if (!on) return <button type="button" onClick={() => setOn(true)} className="font-semibold text-madder underline underline-offset-4">{label}</button>;
  return <div className="swap flex flex-wrap items-center gap-3">{children}<button type="button" onClick={() => setOn(false)} className="btn-line btn-sm">{t.order.keep}</button></div>;
}
