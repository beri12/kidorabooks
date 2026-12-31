import { coverStyle, hashSeed, weavePaths } from "@/lib/tibeb";

export type CoverBook = { title: string; author: string; coverFileId?: string | null };

function Weave({ cols, rows, seed, colors, style }: { cols: number; rows: number; seed: number; colors: readonly string[]; style: React.CSSProperties }) {
  return (
    <svg viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="none" shapeRendering="crispEdges" aria-hidden style={style}>
      {weavePaths(cols, rows, seed).map((d, i) => <path key={i} d={d} fill={colors[i]} />)}
    </svg>
  );
}

/** The seller's photo, or a woven cover drawn from the title. Decorative: the title is always nearby as text. */
export function Cover({ book, className = "" }: { book: CoverBook; className?: string }) {
  if (book.coverFileId) {
    return (
      <div className={`cover bg-cotton ${className}`} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element -- user uploads served by our own route */}
        <img src={`/api/files/${book.coverFileId}`} alt="" loading="lazy" className="h-full w-full object-cover" />
      </div>
    );
  }
  const seed = hashSeed(book.title);
  const c = coverStyle(seed);
  const n = [...book.title].length;
  const size = n > 34 ? 9.5 : n > 20 ? 11.5 : n > 10 ? 14.5 : 18;
  const layout = (seed >>> 11) % 3;
  return (
    <div className={`cover ${className}`} style={{ background: c.ground, color: c.ink }} aria-hidden>
      {layout === 0 && <Weave cols={32} rows={15} seed={seed} colors={c.threads} style={{ left: 0, bottom: "9%", width: "100%", height: "31%" }} />}
      {layout === 1 && <Weave cols={32} rows={11} seed={seed} colors={c.threads} style={{ left: 0, top: 0, width: "100%", height: "23%" }} />}
      {layout === 2 && <Weave cols={13} rows={48} seed={seed} colors={c.threads} style={{ right: 0, top: 0, width: "25%", height: "100%" }} />}
      <div className="absolute flex flex-col" style={{ inset: layout === 0 ? "9% 9% 42% 13%" : layout === 1 ? "31% 9% 8% 13%" : "9% 31% 8% 13%" }}>
        <span className="cover-title" style={{ fontSize: `${size * (layout === 2 ? 0.85 : 1)}cqw` }}>{book.title}</span>
        <span className={layout === 0 ? "mt-[5cqw]" : "mt-auto"} style={{ fontSize: "7cqw", lineHeight: 1.25, fontWeight: 600 }}>{book.author}</span>
      </div>
    </div>
  );
}

/** A cover that hinges open over its pages. Wrap in an element with `book-link` to trigger it. */
export function Book3D({ book, inside }: { book: CoverBook; inside?: string }) {
  return (
    <div className="book">
      <div className="book-lift">
        <div className="book-pages" aria-hidden>
          {inside && <p className="p-[12%] pr-[16%] text-[11px] leading-snug text-soft">{inside}</p>}
        </div>
        <div className="book-front"><Cover book={book} /></div>
      </div>
    </div>
  );
}
