"use client";
import { useEffect, useState } from "react";

/** Runs through the languages on sale once, then rests on the first. `template` contains {l}. */
export function HeroWords({ template, words }: { template: string; words: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (words.length < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let n = 0;
    const id = setInterval(() => { n++; setI(n % words.length); if (n >= words.length) clearInterval(id); }, 1300);
    return () => clearInterval(id);
  }, [words.length]);
  const [before, after] = template.split("{l}");
  return (
    <p className="mt-3 text-lg text-soft sm:text-xl">
      <span className="sr-only">{before}{words.join(", ")}{after}</span>
      <span aria-hidden>{before}<span key={i} className="swap inline-block font-display font-bold text-purple">{words[i]}</span>{after}</span>
    </p>
  );
}
