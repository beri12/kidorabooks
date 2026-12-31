import "server-only";
import { notFound, redirect } from "next/navigation";
import { isLocale } from "@kidora/shared";
import { getDict } from "@/i18n";
import { getAdminDict } from "@/i18n/admin";
import { requirePage } from "./api";

/** Sends people to the right place. The API checks access again on every request. */
export async function sellerPage(params: Promise<{ locale: string }>, path: string) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { seller } = await requirePage(locale, path);
  if (seller?.status !== "approved") redirect(`/${locale}/sell`);
  return { locale, seller, t: getDict(locale) };
}
export async function adminPage(params: Promise<{ locale: string }>, path: string) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  await requirePage(locale, path, "admin");
  return { locale, t: getDict(locale), a: getAdminDict(locale) };
}
