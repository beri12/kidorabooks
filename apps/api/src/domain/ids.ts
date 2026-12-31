import { randomBytes, randomInt } from "node:crypto";
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; // no 0/O, 1/I/L, U
export const randomCode = (n: number) => Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
export const randomToken = () => randomBytes(24).toString("base64url");

/** Keeps Ethiopic letters: they are valid, readable URL slugs. */
export function slugify(s: string) {
  const base = s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return `${base || "book"}-${randomCode(5).toLowerCase()}`;
}
