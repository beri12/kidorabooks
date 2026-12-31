import { settings } from "../db/schema.js";
import type { PlatformSettings } from "@kidora/shared";
import type { Executor } from "../db/index.js";

export const DEFAULT_SETTINGS: PlatformSettings = {
  payoutHoldDays: 7, // return window before a sale can be withdrawn
  minPayout: 50_000, // minor units
  unpaidExpiryHours: 48,
};
export async function getSettings(db: Executor): Promise<PlatformSettings> {
  const rows = await db.select().from(settings);
  const out = { ...DEFAULT_SETTINGS };
  for (const r of rows) if (r.key in out && typeof r.value === "number") out[r.key as keyof PlatformSettings] = r.value;
  return out;
}

export async function saveSettings(db: Executor, values: PlatformSettings) {
  for (const [key, value] of Object.entries(values)) {
    await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  }
}
