"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "./i18n";
import { Icon } from "./icons";

/** A row you can swipe, scroll or step through. A stitched line shows how far along you are. */
export function Rail({ title, href, children }: { title: string; href?: string; children: React.ReactNode }) {
  const { t } = useI18n();
  const ref = useRef<HTMLUListElement>(null), bar = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false, fits: false });
  useEffect(() => {
    const el = ref.current!;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth, p = max > 0 ? el.scrollLeft / max : 0, view = Math.min(1, el.clientWidth / el.scrollWidth);
      if (bar.current) { bar.current.style.width = `${(view + (1 - view) * p) * 100}%`; }
      const next = { start: el.scrollLeft < 8, end: el.scrollLeft > max - 8, fits: max < 8 };
      setEdge((e) => (e.start === next.start && e.end === next.end && e.fits === next.fits ? e : next));
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update); ro.observe(el);
    return () => { el.removeEventListener("scroll", update); ro.disconnect(); };
  }, []);
  const go = (d: number) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <section className="rise">
      <div className="mb-1 flex items-center gap-3">
        <h2 className="text-xl sm:text-2xl">{title}</h2>
        {href && <Link href={href} className="font-semibold text-purple underline-offset-4 hover:underline">{t.home.moreIn}</Link>}
        {!edge.fits && (
          <div className="ml-auto hidden gap-2 sm:flex">
            <button type="button" onClick={() => go(-1)} disabled={edge.start} aria-label={`${t.home.prev}: ${title}`} className="grid size-11 place-items-center rounded-full border border-line transition hover:border-ink active:scale-90 disabled:opacity-30"><Icon name="left" className="size-5" /></button>
            <button type="button" onClick={() => go(1)} disabled={edge.end} aria-label={`${t.home.next}: ${title}`} className="grid size-11 place-items-center rounded-full border border-line transition hover:border-ink active:scale-90 disabled:opacity-30"><Icon name="right" className="size-5" /></button>
          </div>
        )}
      </div>
      <ul ref={ref} className="rail">{children}</ul>
      <div className={`h-1.5 rounded-full bg-cotton ${edge.fits ? "invisible" : ""}`}><div ref={bar} className="stitch h-full w-1/4 rounded-full" /></div>
    </section>
  );
}
