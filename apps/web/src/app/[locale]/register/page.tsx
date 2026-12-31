import Link from "next/link";
import { notFound } from "next/navigation";
import { register } from "@/app/actions/auth";
import { getDict } from "@/i18n";
import { isLocale } from "@kidora/shared";
import { AuthForm } from "@/components/form";
import { TibebBand } from "@/components/motion";

export default async function Page({ params, searchParams }: PageProps<"/[locale]/register">) {
  const { locale } = await params, { next } = await searchParams;
  if (!isLocale(locale)) notFound();
  const t = getDict(locale).auth, n = typeof next === "string" ? next : "";
  return (
    <div className="wrap max-w-lg pt-10">
      <TibebBand rows={7} cell={7} seed="register" className="mb-6 rounded-xl" />
      <h1 className="mb-6 text-3xl font-extrabold">{t.register}</h1>
      <AuthForm mode="register" action={register} next={n} />
      <p className="mt-6">{t.haveAccount} <Link className="font-semibold text-purple underline underline-offset-4" href={`/${locale}/login${n ? `?next=${encodeURIComponent(n)}` : ""}`}>{t.signIn}</Link></p>
    </div>
  );
}
