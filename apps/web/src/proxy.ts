import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, isLocale, type Locale, LOCALES } from "@kidora/shared";

export const LOCALE_COOKIE = "kb_locale";

function detect(req: NextRequest): Locale {
  const saved = req.cookies.get(LOCALE_COOKIE)?.value;
  if (saved && isLocale(saved)) return saved;
  // First language the browser lists that we speak; Amharic if none.
  const accept = (req.headers.get("accept-language") ?? "").toLowerCase();
  const first = accept.split(",").map((p) => p.split(";")[0]!.trim().slice(0, 2)).find((l) => (LOCALES as readonly string[]).includes(l));
  return first && isLocale(first) ? first : DEFAULT_LOCALE;
}

/** What a browser or a payment gateway may reach on the API through this site. Everything else stays server to server. */
const OPEN = /^\/api\/(health|files\/[^/]+|books\/(suggest|cards)|payments\/[^/]+\/notify)$/;

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (/^\/api(\/|$)/.test(pathname)) {
    return OPEN.test(pathname) ? NextResponse.rewrite(new URL(pathname + search, process.env.API_URL || "http://localhost:4000")) : new NextResponse(null, { status: 404 });
  }
  const first = pathname.split("/")[1] ?? "";
  if (isLocale(first)) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = `/${detect(req)}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next|.*\\..*).*)"] };
