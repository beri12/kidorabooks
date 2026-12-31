"use client";
import Link from "next/link";
import { TibebBand } from "@/components/motion";
import { useI18n } from "@/components/i18n";
export default function NotFound() {
  const { t, locale } = useI18n();
  return <div className="wrap max-w-xl py-16 text-center"><TibebBand seed="lost" className="mb-8" /><h1 className="text-3xl font-extrabold">{t.notFound.title}</h1><p className="mt-3 text-soft">{t.notFound.body}</p><Link href={`/${locale}/books`} className="btn-main mt-6">{t.cart.browse}</Link></div>;
}
