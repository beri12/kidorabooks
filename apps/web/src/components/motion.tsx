"use client";
import { LazyMotion, MotionConfig, animate, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { formatMoney } from "@kidora/shared";
import { hashSeed, thread } from "@/lib/tibeb";
import { useI18n } from "./i18n";

const load = () => import("./motion-features").then((m) => m.default);
/** The animation engine arrives after the page is usable, so slow connections aren't held up. */
export function Motion({ children }: { children: React.ReactNode }) {
  return <LazyMotion features={load} strict><MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 420, damping: 36 }}>{children}</MotionConfig></LazyMotion>;
}

/** Money that rolls to its new value. */
export function RollingMoney({ value, className }: { value: number; className?: string }) {
  const { locale } = useI18n();
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  const still = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || shown.current === value) return;
    const set = (v: number) => { shown.current = v; el.textContent = formatMoney(Math.round(v / 100) * 100, "ETB", locale); };
    const done = () => { shown.current = value; el.textContent = formatMoney(value, "ETB", locale); };
    if (still) return done();
    const c = animate(shown.current, value, { duration: 0.45, ease: "easeOut", onUpdate: set, onComplete: done });
    return () => c.stop();
  }, [value, locale, still]);
  return (
    <span className={`tabular-nums ${className ?? ""}`}>
      <span className="sr-only">{formatMoney(value, "ETB", locale)}</span>
      <span aria-hidden ref={ref} suppressHydrationWarning>{formatMoney(shown.current, "ETB", locale)}</span>
    </span>
  );
}

const THREADS = ["", "#6425c9", "#f7b928", "#b81d55"];
/**
 * A strip of tibeb that weaves itself in when it scrolls into view and ripples under
 * the pointer. Draws only while something is moving.
 */
export function TibebBand({ rows = 7, cell = 7, seed = "kidora", className = "" }: { rows?: number; cell?: number; seed?: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext("2d")!;
    const s = hashSeed(seed), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cols = 0, woven = 0, raf = 0, visible = false, last = 0;
    let ripples: { x: number; t: number }[] = [];
    const draw = (now: number) => {
      raf = 0;
      const dt = Math.min(50, now - (last || now)); last = now;
      if (visible) woven = still ? cols : Math.min(cols, woven + dt * cols / 900);
      ripples = ripples.filter((r) => now - r.t < 900);
      g.clearRect(0, 0, cv.width, cv.height);
      for (let x = 0; x < woven; x++) for (let y = 0; y < rows; y++) {
        let shift = 0, dy = 0;
        for (const r of ripples) {
          const age = (now - r.t) / 900, dist = Math.abs(x - r.x) - age * 26;
          if (Math.abs(dist) < 4) { shift = 1; dy += Math.cos((dist / 4) * Math.PI / 2) * cell * (1 - age); }
        }
        const t = (thread(x, y, rows, s) + shift) % 4;
        if (t) { g.fillStyle = THREADS[t]!; g.fillRect(x * cell, y * cell - dy, cell - 0.6, cell - 0.6); }
      }
      if ((visible && woven < cols) || ripples.length) raf = requestAnimationFrame(draw); else last = 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const size = () => {
      const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth;
      const full = cols > 0 && woven >= cols;
      cv.width = w * d; cv.height = rows * cell * d; g.setTransform(d, 0, 0, d, 0, 0);
      cols = Math.ceil(w / cell); if (full) woven = cols; kick();
    };
    const move = (e: PointerEvent) => {
      if (still) return;
      const x = Math.floor((e.clientX - cv.getBoundingClientRect().left) / cell), prev = ripples.at(-1);
      if (!prev || Math.abs(prev.x - x) > 5 || performance.now() - prev.t > 350) { ripples.push({ x, t: performance.now() }); if (ripples.length > 6) ripples.shift(); kick(); }
    };
    const io = new IntersectionObserver(([e]) => { if (e!.isIntersecting) { visible = true; kick(); io.disconnect(); } });
    const ro = new ResizeObserver(size);
    ro.observe(cv); io.observe(cv);
    cv.addEventListener("pointermove", move); cv.addEventListener("pointerdown", move);
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); cv.removeEventListener("pointermove", move); cv.removeEventListener("pointerdown", move); };
  }, [rows, cell, seed]);
  return <canvas ref={ref} aria-hidden className={`block w-full touch-pan-y ${className}`} style={{ height: rows * cell }} />;
}
