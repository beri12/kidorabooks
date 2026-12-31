"use client";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useRef } from "react";
import { useScrollLock } from "./header";
import { Icon } from "./icons";

/** Side drawer on the right. Drag it away, press Escape or tap outside to close. Keeps focus inside. */
export function Sheet({ open, onClose, title, closeLabel, children }: { open: boolean; onClose: () => void; title: string; closeLabel: string; children: React.ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useScrollLock(open);
  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab" || !panel.current) return;
      const f = [...panel.current.querySelectorAll<HTMLElement>("a[href],button:not(:disabled),input,select")].filter((x) => x.offsetParent);
      const first = f[0], last = f.at(-1);
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); back?.focus(); };
  }, [open]);
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <m.div className="absolute inset-0 bg-ink/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <m.div ref={panel} role="dialog" aria-modal aria-label={title} tabIndex={-1}
            className="absolute inset-y-0 right-0 flex w-[min(430px,94vw)] flex-col bg-white outline-none"
            initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 38 }}
            drag="x" dragDirectionLock dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: 0, right: 0.8 }}
            onDragEnd={(_, i) => { if (i.offset.x > 110 || i.velocity.x > 500) onClose(); }}>
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <h2 className="text-xl">{title}</h2>
              <button type="button" onClick={onClose} aria-label={closeLabel} className="grid size-11 place-items-center rounded-full hover:bg-cotton active:scale-90"><Icon name="close" /></button>
            </div>
            {children}
          </m.div>
        </div>
      )}
    </AnimatePresence>
  );
}
