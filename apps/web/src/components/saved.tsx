"use client";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useMemo, useState } from "react";
import type { BookCardData } from "@kidora/shared";
import { setSaved } from "@/app/actions/shop";
import { BookCard } from "./book-card";
import { useI18n } from "./i18n";
import { Icon } from "./icons";

const Ctx = createContext<{ has: (id: string) => boolean; toggle: (id: string) => void } | null>(null);

/** `initial` is null for visitors who aren't signed in. */
export function SavedProvider({ initial, children }: { initial: string[] | null; children: React.ReactNode }) {
  const [ids, setIds] = useState(() => new Set(initial));
  const { locale } = useI18n();
  const router = useRouter(), path = usePathname();
  const value = useMemo(() => {
    const put = (id: string, on: boolean) => setIds((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
    return {
      has: (id: string) => ids.has(id),
      toggle: (id: string) => {
        if (!initial) return router.push(`/${locale}/login?next=${encodeURIComponent(path)}`);
        const on = !ids.has(id);
        put(id, on); // show it now, take it back if the server disagrees
        void setSaved(id, on).then((r) => { if (r?.error) put(id, !on); }, () => put(id, !on));
      },
    };
  }, [ids, initial, locale, path, router]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useSaved = () => useContext(Ctx)!;

export function SaveHeart({ id, title, className = "", label }: { id: string; title: string; className?: string; label?: boolean }) {
  const { t } = useI18n();
  const { has, toggle } = useSaved();
  const on = has(id), text = on ? t.book.unsave : t.book.save;
  return (
    <button type="button" aria-pressed={on} aria-label={`${t.book.save}: ${title}`} title={text} onClick={() => toggle(id)}
      className={`transition active:scale-85 ${on ? "text-rose" : "text-deep"} ${label ? "btn-line" : "grid size-10 place-items-center rounded-full bg-white/90 shadow-sm shadow-ink/20 hover:bg-white"} ${className}`}>
      <span className={`heart relative grid place-items-center ${on ? "is-on" : ""}`}><Icon name="heart" className="size-5" /></span>{label && text}
    </button>
  );
}

export function SavedList({ books }: { books: BookCardData[] }) {
  const { has } = useSaved();
  const { t } = useI18n();
  const left = books.filter((b) => has(b.id));
  if (!left.length) return <div className="swap rounded-3xl bg-cotton px-6 py-16 text-center"><Icon name="heart" className="mx-auto size-10 text-purple" /><h2 className="mt-4 text-2xl">{t.saved.empty}</h2><p className="mt-2 text-soft">{t.saved.emptyBody}</p></div>;
  return <ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-4 lg:grid-cols-6">{left.map((b) => <li key={b.id}><BookCard book={b} /></li>)}</ul>;
}
