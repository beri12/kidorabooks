import Link from "next/link";
import { notFound } from "next/navigation";
import { login } from "@/app/actions/auth";
import { getDict } from "@/i18n";
import { isLocale } from "@kidora/shared";
import { AuthForm } from "@/components/form";
import { TibebBand } from "@/components/motion";

export default async function Page({ params, searchParams }: PageProps<"/[locale]/login">) {
  const { locale } = await params, { next } = await searchParams;
  if (!isLocale(locale)) notFound();
  const t = getDict(locale).auth, n = typeof next === "string" ? next : "";
  return (
    <div className="wrap max-w-lg pt-10">
      <TibebBand rows={7} cell={7} seed="login" className="mb-6 rounded-xl" />
      <h1 className="mb-6 text-3xl font-extrabold">{t.signIn}</h1>
      <AuthForm mode="login" action={login} next={n} />
      <p className="mt-6">{t.noAccount} <Link className="font-semibold text-purple underline underline-offset-4" href={`/${locale}/register${n ? `?next=${encodeURIComponent(n)}` : ""}`}>{t.register}</Link></p>
    </div>
  );
}
