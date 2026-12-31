import "server-only";
import { notFound, redirect } from "next/navigation";
import { getDict } from "@/i18n";
import { getAdminDict } from "@/i18n/admin";
import { isLocale } from "@/i18n/config";
import { requirePage } from "./auth";

/** Layouts don't re-run on every navigation, so each page checks access for itself. */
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
