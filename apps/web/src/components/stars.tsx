"use client";
import { fmt } from "@kidora/shared";
import { useI18n } from "./i18n";

export function Stars({ sum, count, bare, className = "" }: { sum: number; count: number; /** just the picture, when words stand beside it */ bare?: boolean; className?: string }) {
  const { t } = useI18n();
  const avg = count ? sum / count : 0, n = avg.toFixed(1).replace(/\.0$/, "");
  return (
    <span className={`flex items-center gap-1.5 ${className}`}>
      <span className="stars" style={{ "--fill": `${avg * 20}%` } as React.CSSProperties} aria-hidden />
      {!bare && <><span className="sr-only">{fmt(t.reviews.outOf, { n })}, {count === 1 ? t.reviews.one : fmt(t.reviews.count, { n: count })}</span><span className="text-soft" aria-hidden>{count}</span></>}
    </span>
  );
}
