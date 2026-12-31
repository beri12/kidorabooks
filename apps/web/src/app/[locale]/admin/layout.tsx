import { adminPage } from "@/lib/page-guards";
import { Tabs } from "@/components/tabs";
export default async function Layout({ children, params }: LayoutProps<"/[locale]/admin">) {
  const { locale, a } = await adminPage(params, "/admin");
  return <div className="wrap max-w-6xl pt-8"><h1 className="mb-3 text-3xl font-extrabold">{a.title}</h1><Tabs label={a.title} base={`/${locale}/admin`} tabs={Object.entries(a.tabs)} />{children}</div>;
}
