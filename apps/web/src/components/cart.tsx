"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { BookCardData } from "@kidora/shared";

export type CartLine = { book: BookCardData; quantity: number };
const KEY = "kb_cart_v1";
const EMPTY: CartLine[] = [];
let cache: { raw: string | null; lines: CartLine[] } = { raw: null, lines: EMPTY };
const listeners = new Set<() => void>();

function read(): CartLine[] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { return cache.lines; } // private mode: keep in memory
  if (raw !== cache.raw) {
    let lines = EMPTY;
    try { const v = JSON.parse(raw ?? "[]"); if (Array.isArray(v)) lines = v.filter((l) => l?.book?.id && l.quantity > 0); } catch { /* corrupt: start fresh */ }
    cache = { raw, lines };
  }
  return cache.lines;
}
function write(lines: CartLine[]) {
  const raw = JSON.stringify(lines);
  cache = { raw, lines };
  try { localStorage.setItem(KEY, raw); } catch { /* memory only */ }
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  window.addEventListener("storage", l);
  return () => { listeners.delete(l); window.removeEventListener("storage", l); };
}

const Ctx = createContext<{ open: boolean; setOpen: (v: boolean) => void } | null>(null);
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const v = useMemo(() => ({ open, setOpen }), [open]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}

export function useCart() {
  const ui = useContext(Ctx)!;
  const lines = useSyncExternalStore(subscribe, read, () => EMPTY);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const setQuantity = useCallback((id: string, q: number) => write(read().flatMap((l) => (l.book.id !== id ? [l] : q > 0 ? [{ ...l, quantity: Math.min(q, l.book.stock) }] : []))), []);
  const add = useCallback((book: BookCardData) => {
    const cur = read();
    const hit = cur.find((l) => l.book.id === book.id);
    write(hit ? cur.map((l) => (l === hit ? { book, quantity: Math.min(l.quantity + 1, book.stock) } : l)) : [...cur, { book, quantity: 1 }]);
  }, []);
  /** Applies fresh server data. Returns true if anything the customer saw has changed. */
  const sync = useCallback((fresh: BookCardData[]) => {
    const byId = new Map(fresh.map((b) => [b.id, b]));
    let changed = false;
    const next = read().flatMap((l) => {
      const book = byId.get(l.book.id);
      const quantity = Math.min(l.quantity, book?.stock ?? 0);
      if (!book || quantity !== l.quantity || book.price !== l.book.price) changed = true;
      return book && quantity > 0 ? [{ book, quantity }] : [];
    });
    write(next);
    return changed;
  }, []);
  return {
    ...ui, lines, ready, add, setQuantity, sync, clear: useCallback(() => write([]), []),
    count: lines.reduce((n, l) => n + l.quantity, 0), subtotal: lines.reduce((n, l) => n + l.quantity * l.book.price, 0),
  };
}

/** Sends a copy of the cover in an arc to the cart icon. Decoration only. */
export function flyToCart(from: Element | null) {
  const target = [...document.querySelectorAll("[data-cart-target]")].find((e) => e.getClientRects().length > 0);
  if (!from || !target || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const a = from.getBoundingClientRect(), b = target.getBoundingClientRect();
  const ghost = from.cloneNode(true) as HTMLElement;
  Object.assign(ghost.style, { position: "fixed", left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, margin: "0", zIndex: "100", pointerEvents: "none" });
  document.body.append(ghost);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2), s = Math.max(0.08, 24 / a.width);
  const lift = dy < 0 ? 0 : -80;
  ghost.animate([
    { transform: "none" },
    { transform: `translate(${dx * 0.45}px, ${dy * 0.35 + lift - 40}px) scale(.6) rotate(-10deg)`, offset: 0.45 },
    { transform: `translate(${dx}px, ${dy}px) scale(${s}) rotate(14deg)`, opacity: 0.7 },
  ], { duration: 620, easing: "cubic-bezier(.45,.05,.55,.95)" }).finished.finally(() => {
    ghost.remove();
    target.animate([{ transform: "scale(1)" }, { transform: "scale(1.35)" }, { transform: "scale(1)" }], { duration: 320, easing: "ease-out" });
  });
}
