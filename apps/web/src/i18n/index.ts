import { am } from "./am";
import { en, type Dict } from "./en";
import type { Locale } from "@kidora/shared";
const dicts: Record<Locale, Dict> = { am, en };
export const getDict = (l: Locale) => dicts[l];
export type { Dict };
