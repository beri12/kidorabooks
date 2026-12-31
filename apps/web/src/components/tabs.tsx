"use client";
import * as m from "motion/react-m";
import Link from "next/link";
import { usePathname } from "next/navigation";
export function Tabs({ base, tabs, label }: { base: string; tabs: [slug: string, label: string][]; label: string }) {
  const path = usePathname();
  const active = (s: string) => (s ? path.startsWith(`${base}/${s}`) : path === base);
  return (
    <nav aria-label={label} className="mb-6 flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]">
      {tabs.map(([s, l]) => <Link key={s} href={s ? `${base}/${s}` : base} aria-current={active(s) ? "page" : undefined} className={`relative whitespace-nowrap px-4 py-3 font-semibold ${active(s) ? "text-purple" : "text-soft hover:text-ink"}`}>{l}{active(s) && <m.span layoutId={`tab${base}`} className="stitch absolute inset-x-2 bottom-0 h-1.5 rounded-full" />}</Link>)}
    </nav>
  );
}
