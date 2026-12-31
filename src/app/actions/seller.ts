"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { categories, CONDITIONS, listings, SELLER_TYPES, sellers, type Condition, type PayoutAccount, type SellerType } from "@/db/schema";
import { attempt, str, uuidField, type ActionResult } from "@/lib/action";
import { requireSeller, requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { saveImage } from "@/lib/files";
import { slugify } from "@/lib/ids";
import { requestPayout } from "@/lib/ledger";
import { parseMoney } from "@/lib/money";
import { advanceShipment } from "@/lib/orders";
import { normalizePhone } from "@/lib/phone";
import { buildSearchText } from "@/lib/search";
import { LANGUAGES } from "@/lib/languages";

function payoutAccount(f: FormData): PayoutAccount {
  const method = str(f, "method") as PayoutAccount["method"];
  const accountName = str(f, "accountName", 100);
  let accountNumber = str(f, "accountNumber", 40).replace(/\s/g, "");
  const bankName = str(f, "bankName", 80);
  if (!["bank", "telebirr", "cbe_birr"].includes(method) || !accountName) throw new AppError("account");
  if (method === "bank") {
    if (!bankName || !/^\d{8,20}$/.test(accountNumber)) throw new AppError("account");
    return { method, bankName, accountName, accountNumber };
  }
  accountNumber = normalizePhone(accountNumber) ?? "";
  if (!accountNumber) throw new AppError("phone");
  return { method, accountName, accountNumber };
}

export async function applyAsSeller(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const v = await requireUser();
    if (v.seller && v.seller.status !== "rejected") throw new AppError("notAllowed");
    const type = str(f, "type") as SellerType;
    const name = str(f, "name", 80);
    const licenseNumber = str(f, "licenseNumber", 40) || null;
    if (!SELLER_TYPES.includes(type)) throw new AppError("required");
    if (name.length < 2) throw new AppError("name");
    if ((type === "bookstore" || type === "publisher") && !licenseNumber) throw new AppError("license");
    const account = payoutAccount(f);
    const db = await getDb();
    const documentFileId = (await saveImage(db, f.get("document"), "admin", v.id)) ?? v.seller?.documentFileId ?? null;
    if (!documentFileId) throw new AppError("document");
    const values = { type, name, bio: str(f, "bio", 600), licenseNumber, documentFileId, payoutAccount: account, status: "pending" as const };
    if (v.seller) await db.update(sellers).set(values).where(eq(sellers.id, v.seller.id));
    else await db.insert(sellers).values({ ...values, userId: v.id, slug: slugify(name), countryCode: "ET" });
    revalidatePath("/[locale]/sell", "page");
  });
}

/** ISBN-10/13 including the check digit. */
function validIsbn(s: string) {
  if (/^\d{13}$/.test(s)) return [...s].reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0;
  if (/^\d{9}[\dX]$/.test(s)) return [...s].reduce((n, c, i) => n + (c === "X" ? 10 : Number(c)) * (10 - i), 0) % 11 === 0;
  return false;
}
const intField = (f: FormData, k: string, lo: number, hi: number) => {
  const v = str(f, k);
  if (!v) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw new AppError("required");
  return n;
};

export async function createListing(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const v = await requireSeller();
    const db = await getDb();
    const title = str(f, "title", 160), author = str(f, "author", 120);
    const condition = str(f, "condition") as Condition;
    const language = str(f, "language");
    const conditionNote = str(f, "conditionNote", 500) || null;
    const [category] = await db.select().from(categories).where(eq(categories.id, uuidField(f, "categoryId")));
    if (!title || !author || !category || !CONDITIONS.includes(condition) || !(LANGUAGES as readonly string[]).includes(language)) throw new AppError("required");
    if (condition !== "new" && !conditionNote) throw new AppError("conditionNote");
    const price = parseMoney(str(f, "price"));
    if (!price) throw new AppError("price");
    const stock = intField(f, "stock", 1, 10_000);
    if (!stock) throw new AppError("stock");
    const isbn = str(f, "isbn").replace(/[\s-]/g, "").toUpperCase() || null;
    if (isbn && !validIsbn(isbn)) throw new AppError("isbn");
    const titleAlt = str(f, "titleAlt", 160) || null, authorAlt = str(f, "authorAlt", 120) || null;
    await db.insert(listings).values({
      slug: slugify(titleAlt ?? title), sellerId: v.seller.id, categoryId: category.id, title, titleAlt, author, authorAlt, language, condition, conditionNote,
      description: str(f, "description", 3000), isbn, price, currency: "ETB", stock,
      publishedYear: intField(f, "publishedYear", 1000, 2100), pages: intField(f, "pages", 1, 20_000),
      searchText: buildSearchText([title, titleAlt, author, authorAlt, isbn]),
      coverFileId: await saveImage(db, f.get("cover"), "public", v.id),
    });
    redirect(`/${str(f, "locale") === "en" ? "en" : "am"}/seller/books?added=1`);
  });
}

/** Price and stock can change freely; anything that describes the book goes through review again. */
export async function updateListing(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const v = await requireSeller();
    const mine = and(eq(listings.id, uuidField(f, "id")), eq(listings.sellerId, v.seller.id));
    const db = await getDb();
    if (str(f, "intent") === "archive") {
      await db.update(listings).set({ status: "archived" }).where(mine);
    } else {
      const price = parseMoney(str(f, "price"));
      if (!price) throw new AppError("price");
      const stock = Number(str(f, "stock") || NaN);
      if (!Number.isInteger(stock) || stock < 0 || stock > 10_000) throw new AppError("stock");
      await db.update(listings).set({ price, stock }).where(mine);
    }
    revalidatePath("/[locale]/seller/books", "page");
  });
}

export async function moveParcel(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const v = await requireSeller();
    const to = str(f, "to");
    if (to !== "confirmed" && to !== "shipped") throw new AppError("notAllowed");
    await advanceShipment(await getDb(), uuidField(f, "shipmentId"), to, { userId: v.id, as: "seller", sellerId: v.seller.id });
    revalidatePath("/[locale]/seller/orders", "page");
  });
}

export async function withdraw(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const v = await requireSeller();
    const amount = parseMoney(str(f, "amount"));
    if (!amount) throw new AppError("price");
    await requestPayout(await getDb(), v.seller.id, amount);
    revalidatePath("/[locale]/seller", "page");
  });
}
