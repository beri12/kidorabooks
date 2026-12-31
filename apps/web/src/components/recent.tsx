"use client";
import { useEffect, useState } from "react";
import type { BookCardData } from "@kidora/shared";
import { BookCard } from "./book-card";
import { useI18n } from "./i18n";
import { Rail } from "./rail";

const KEY = "kb_seen_v1";

/** Books this browser opened lately. The list never leaves the device except to ask for current prices. */
export function Recent({ current }: { /** the book being viewed: remembered, but not shown to itself */ current?: string }) {
  const { t } = useI18n();
  const [books, setBooks] = useState<BookCardData[]>([]);
  useEffect(() => {
    let ids: string[] = [];
    try { const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]"); if (Array.isArray(v)) ids = v.filter((x) => typeof x === "string"); } catch { /* storage blocked or corrupt */ }
    const others = ids.filter((i) => i !== current);
    if (current) try { localStorage.setItem(KEY, JSON.stringify([current, ...others].slice(0, 13))); } catch { /* not remembered, nothing else breaks */ }
    if (!others.length) return;
    const stop = new AbortController();
    fetch(`/api/books/cards?ids=${encodeURIComponent(others.join(","))}`, { signal: stop.signal })
      .then((r) => (r.ok ? (r.json() as Promise<BookCardData[]>) : []))
      .then((got) => setBooks(others.flatMap((id) => got.find((b) => b.id === id) ?? [])), () => { /* a missing row is fine */ });
    return () => stop.abort();
  }, [current]);
  if (!books.length) return null;
  return <Rail title={t.home.recent}>{books.map((b) => <li key={b.id} className="w-36 sm:w-44"><BookCard book={b} morph={false} /></li>)}</Rail>;
}
