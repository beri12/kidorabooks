import { files } from "../db/schema.js";
import type { Executor } from "../db/index.js";
import { AppError } from "../common/errors.js";

export const MAX_IMAGE = 3 * 1024 * 1024;

/** Trust the bytes, not the name or the browser's claimed type. */
export function sniffImage(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const a = (i: number, n: number) => String.fromCharCode(...b.slice(i, i + n));
  if (a(0, 4) === "RIFF" && a(8, 4) === "WEBP") return "image/webp";
  return null;
}

/** Returns the new file id, or null when the field was left empty. */
export async function saveImage(db: Executor, upload: { buffer: Uint8Array } | undefined, visibility: "public" | "admin", ownerId: string | null) {
  if (!upload?.buffer.length) return null;
  if (upload.buffer.length > MAX_IMAGE) throw new AppError("fileTooLarge");
  const data = new Uint8Array(upload.buffer);
  const mime = sniffImage(data);
  if (!mime) throw new AppError("fileType");
  const [row] = await db.insert(files).values({ ownerId, visibility, mime, data }).returning({ id: files.id });
  return row!.id;
}
