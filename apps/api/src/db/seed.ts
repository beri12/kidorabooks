import { eq } from "drizzle-orm";
import type { Db } from "./index.js";
import { categories, commissionRules, countries, currencies, deliveryRates, listings, locations, paymentProviders, sellers, shipments, users } from "./schema.js";
import { hashPassword } from "../domain/password.js";
import { buildSearchText, findRate, quoteDelivery, type Condition, type SellerType } from "@kidora/shared";
import { advanceShipment, placeOrder } from "../domain/orders.js";
import { saveReview } from "../domain/reviews.js";
import { loadDelivery } from "../domain/delivery.js";
import { randomUUID } from "node:crypto";

const CATEGORIES: [slug: string, en: string, am: string][] = [
  ["fiction", "Fiction", "ልብ ወለድ"], ["poetry-drama", "Poetry and drama", "ግጥምና ተውኔት"], ["history", "History", "ታሪክ"],
  ["biography", "Biography and memoir", "የሕይወት ታሪክ"], ["religion", "Religion", "ሃይማኖት"], ["children", "Children", "የልጆች"],
  ["textbooks", "Textbooks", "የትምህርት መጻሕፍት"], ["business", "Business", "ንግድ"],
];

type Loc = [slug: string, en: string, am: string];
/** Fees are starting points in birr. Change them in Admin → Delivery. */
const REGIONS: { loc: Loc; fee: number; extra: number; eta: [number, number]; cod: boolean; freeOver?: number; kind: string; children: Loc[] }[] = [
  { loc: ["addis-ababa", "Addis Ababa", "አዲስ አበባ"], fee: 120, extra: 40, eta: [1, 2], cod: true, freeOver: 3000, kind: "subcity", children: [
    ["bole", "Bole", "ቦሌ"], ["yeka", "Yeka", "የካ"], ["kirkos", "Kirkos", "ቂርቆስ"], ["arada", "Arada", "አራዳ"], ["lideta", "Lideta", "ልደታ"], ["addis-ketema", "Addis Ketema", "አዲስ ከተማ"],
    ["gullele", "Gullele", "ጉለሌ"], ["kolfe-keranio", "Kolfe Keranio", "ኮልፌ ቀራኒዮ"], ["nifas-silk-lafto", "Nifas Silk-Lafto", "ንፋስ ስልክ ላፍቶ"], ["akaki-kality", "Akaki Kality", "አቃቂ ቃሊቲ"], ["lemi-kura", "Lemi Kura", "ለሚ ኩራ"]] },
  { loc: ["oromia", "Oromia", "ኦሮሚያ"], fee: 220, extra: 60, eta: [2, 5], cod: true, kind: "city", children: [["adama", "Adama", "አዳማ"], ["bishoftu", "Bishoftu", "ቢሾፍቱ"], ["jimma", "Jimma", "ጅማ"], ["shashemene", "Shashemene", "ሻሸመኔ"], ["nekemte", "Nekemte", "ነቀምቴ"]] },
  { loc: ["amhara", "Amhara", "አማራ"], fee: 250, extra: 60, eta: [3, 6], cod: false, kind: "city", children: [["bahir-dar", "Bahir Dar", "ባሕር ዳር"], ["gondar", "Gondar", "ጎንደር"], ["dessie", "Dessie", "ደሴ"], ["debre-birhan", "Debre Birhan", "ደብረ ብርሃን"]] },
  { loc: ["sidama", "Sidama", "ሲዳማ"], fee: 230, extra: 60, eta: [2, 5], cod: true, kind: "city", children: [["hawassa", "Hawassa", "ሐዋሳ"]] },
  { loc: ["dire-dawa", "Dire Dawa", "ድሬዳዋ"], fee: 260, extra: 60, eta: [3, 6], cod: false, kind: "city", children: [["dire-dawa-city", "Dire Dawa city", "ድሬዳዋ ከተማ"]] },
  { loc: ["harari", "Harari", "ሐረሪ"], fee: 270, extra: 60, eta: [3, 6], cod: false, kind: "city", children: [["harar", "Harar", "ሐረር"]] },
  { loc: ["tigray", "Tigray", "ትግራይ"], fee: 300, extra: 70, eta: [4, 8], cod: false, kind: "city", children: [["mekelle", "Mekelle", "መቐለ"], ["axum", "Axum", "አክሱም"], ["adigrat", "Adigrat", "ዓዲግራት"]] },
  { loc: ["south-ethiopia", "South Ethiopia", "ደቡብ ኢትዮጵያ"], fee: 260, extra: 60, eta: [3, 7], cod: false, kind: "city", children: [["arba-minch", "Arba Minch", "አርባ ምንጭ"], ["wolaita-sodo", "Wolaita Sodo", "ወላይታ ሶዶ"]] },
  { loc: ["central-ethiopia", "Central Ethiopia", "ማዕከላዊ ኢትዮጵያ"], fee: 240, extra: 60, eta: [3, 6], cod: false, kind: "city", children: [["hosaena", "Hosaena", "ሆሳዕና"]] },
  { loc: ["south-west", "South West Ethiopia", "ደቡብ ምዕራብ ኢትዮጵያ"], fee: 300, extra: 70, eta: [4, 8], cod: false, kind: "city", children: [["bonga", "Bonga", "ቦንጋ"]] },
  { loc: ["somali", "Somali", "ሶማሌ"], fee: 300, extra: 70, eta: [4, 8], cod: false, kind: "city", children: [["jigjiga", "Jigjiga", "ጅግጅጋ"]] },
  { loc: ["afar", "Afar", "አፋር"], fee: 320, extra: 70, eta: [4, 9], cod: false, kind: "city", children: [["semera", "Semera", "ሰመራ"]] },
  { loc: ["benishangul-gumuz", "Benishangul-Gumuz", "ቤኒሻንጉል ጉሙዝ"], fee: 320, extra: 70, eta: [4, 9], cod: false, kind: "city", children: [["assosa", "Assosa", "አሶሳ"]] },
  { loc: ["gambela", "Gambela", "ጋምቤላ"], fee: 330, extra: 70, eta: [4, 9], cod: false, kind: "city", children: [["gambela-city", "Gambela city", "ጋምቤላ ከተማ"]] },
];

/** Data every installation needs. Safe to run again: never overwrites what an admin changed. */
export async function seedReference(db: Db) {
  await db.insert(currencies).values([{ code: "ETB", minorUnit: 2, name: { en: "Ethiopian birr", am: "የኢትዮጵያ ብር" } }]).onConflictDoNothing();
  await db.insert(countries).values([{ code: "ET", name: { en: "Ethiopia", am: "ኢትዮጵያ" }, dialCode: "+251", defaultCurrency: "ETB" }]).onConflictDoNothing();
  await db.insert(categories).values(CATEGORIES.map(([slug, en, am], sort) => ({ slug, name: { en, am }, sort }))).onConflictDoNothing();
  await db.insert(commissionRules).values({ scope: "global", percentBps: 1000 }).onConflictDoNothing();
  const et = { countries: ["ET"], currencies: ["ETB"] };
  await db.insert(paymentProviders).values([
    { code: "telebirr", sort: 0, enabled: false, ...et }, { code: "cbe_birr", sort: 1, enabled: false, ...et },
    { code: "bank_transfer", sort: 2, enabled: false, ...et }, { code: "cod", sort: 3, enabled: true, ...et },
  ]).onConflictDoNothing();
  const existing = new Set((await db.select({ slug: locations.slug }).from(locations)).map((l) => l.slug));
  for (const [i, r] of REGIONS.entries()) {
    const [slug, en, am] = r.loc;
    if (existing.has(slug)) continue;
    const [region] = await db.insert(locations).values({ countryCode: "ET", kind: "region", slug, name: { en, am }, sort: i * 100 }).returning();
    const children: Loc[] = slug === "addis-ababa" ? r.children : [...r.children, [`${slug}-other`, "Another town", "ሌላ ከተማ"]];
    await db.insert(locations).values(children.map(([s, e, a], j) => ({ countryCode: "ET", parentId: region!.id, kind: r.kind, slug: s, name: { en: e, am: a }, sort: i * 100 + j + 1 })));
    await db.insert(deliveryRates).values({
      locationId: region!.id, currency: "ETB", baseFee: r.fee * 100, extraParcelFee: r.extra * 100, freeOver: r.freeOver ? r.freeOver * 100 : null,
      etaMinDays: r.eta[0], etaMaxDays: r.eta[1], codEnabled: r.cod,
    });
  }
}

const DEMO_SELLERS: { name: string; type: SellerType; bio: string }[] = [
  { name: "Demo: Arat Kilo Books", type: "bookstore", bio: "Demo bookstore. Amharic classics and history." },
  { name: "Demo: Hana's shelf", type: "individual", bio: "Demo reader selling books from home." },
  { name: "Demo: Blue Nile Press", type: "publisher", bio: "Demo publisher." },
];
type DemoBook = { t: string; ta?: string; a: string; aa?: string; l: string; c: Condition; cat: string; p: number; s: number; n: number; y?: number; note?: string; d: string };
/** Real titles, invented sellers, prices, stock and condition. */
const DEMO_BOOKS: DemoBook[] = [
  { t: "The Emperor's birds", a: "Demo author", l: "en", c: "new", cat: "children", p: 180, s: 2, n: 30, d: "Placeholder title that shows how a new author's book looks on Kidora." },
  { t: "Silly Mammo", a: "Yohannes Gebregeorgis", l: "en", c: "new", cat: "children", p: 220, s: 2, n: 18, d: "An Ethiopian folk tale retold for young readers." },
  { t: "Aqoondarro waa u nacab jacayl", ta: "Ignorance is the Enemy of Love", a: "Faarax M. J. Cawl", l: "so", c: "used", cat: "fiction", p: 540, s: 1, n: 1, y: 1974, note: "Cover rubbed at the corners, pages clean.", d: "A landmark Somali-language novel built around the poetry of its lovers." },
  { t: "ሓደ ዛንታ", ta: "Hade Zanta (The Conscript)", a: "ገብረየሱስ ኃይሉ", aa: "Gebreyesus Hailu", l: "ti", c: "rare", cat: "fiction", p: 2400, s: 0, n: 1, y: 1950, note: "Early printing. Spine repaired, all pages present.", d: "One of the first novels in Tigrinya: conscripts sent to fight in Libya under Italian command." },
  { t: "Greater Ethiopia", a: "Donald N. Levine", l: "en", c: "used", cat: "history", p: 980, s: 1, n: 1, y: 1974, note: "Pencil notes in chapters 2 and 5.", d: "A sociologist's account of how a multiethnic society took shape." },
  { t: "Godaannisa", a: "Dhaabaa Wayyeessaa", aa: "Dhaba Wayessa", l: "om", c: "used", cat: "fiction", p: 620, s: 0, n: 2, note: "Light wear, previous owner's name inside.", d: "A widely loved Afaan Oromo novel. The title means scar." },
  { t: "Notes from the Hyena's Belly", a: "Nega Mezlekia", l: "en", c: "used", cat: "biography", p: 560, s: 1, n: 1, y: 2000, note: "Creased spine, tight binding.", d: "A memoir of growing up in Jijiga through revolution and war." },
  { t: "Cutting for Stone", a: "Abraham Verghese", l: "en", c: "used", cat: "fiction", p: 480, s: 1, n: 2, y: 2009, note: "Good reading copy.", d: "Twin brothers come of age in a mission hospital in Addis Ababa." },
  { t: "ክብረ ነገሥት", ta: "Kebra Nagast", a: "ያልታወቀ", aa: "Traditional", l: "gez", c: "rare", cat: "religion", p: 6500, s: 0, n: 1, note: "Leather-bound, some water marking to the first gathering.", d: "The Glory of the Kings: the epic that carries the story of Solomon and Makeda." },
  { t: "A History of Modern Ethiopia, 1855–1991", a: "Bahru Zewde", l: "en", c: "new", cat: "history", p: 750, s: 0, n: 12, d: "The standard one-volume history, from Tewodros II to the fall of the Derg." },
  { t: "እሳት ወይ አበባ", ta: "Esat Wey Abeba", a: "ጸጋዬ ገብረ መድኅን", aa: "Tsegaye Gebre-Medhin", l: "am", c: "used", cat: "poetry-drama", p: 850, s: 0, n: 1, note: "Yellowed pages, cover intact.", d: "Fire or Flower: the poet laureate's celebrated collection." },
  { t: "The Shadow King", a: "Maaza Mengiste", l: "en", c: "new", cat: "fiction", p: 890, s: 2, n: 9, y: 2019, d: "Women soldiers in the war against Mussolini's invasion. Shortlisted for the Booker Prize." },
  { t: "ልብ ወለድ ታሪክ", ta: "Lebb Wolled Tarik (Tobiya)", a: "አፈወርቅ ገብረ ኢየሱስ", aa: "Afework Gebreyesus", l: "am", c: "rare", cat: "fiction", p: 9800, s: 0, n: 1, y: 1908, note: "Rebound. Title page in facsimile.", d: "Printed in Rome in 1908 and generally called the first novel in Amharic." },
  { t: "ደርቶጋዳ", ta: "Dertogada", a: "ይስማዕከ ወርቁ", aa: "Yismaeke Worku", l: "am", c: "new", cat: "fiction", p: 390, s: 2, n: 25, d: "A fast-moving thriller that brought a new generation to Amharic fiction." },
  { t: "ከአድማስ ባሻገር", ta: "Keadmas Bashager", a: "በዓሉ ግርማ", aa: "Bealu Girma", l: "am", c: "used", cat: "fiction", p: 420, s: 1, n: 2, note: "Cover faded, no missing pages.", d: "Beyond the Horizon: an artist's restless search for meaning in Addis Ababa." },
  { t: "ኦሮማይ", ta: "Oromay", a: "በዓሉ ግርማ", aa: "Bealu Girma", l: "am", c: "new", cat: "fiction", p: 450, s: 0, n: 14, y: 1983, d: "The novel about the Red Star campaign that was pulled from shelves within days of release." },
  { t: "ፍቅር እስከ መቃብር", ta: "Fikir Eske Mekabir (Love Unto Death)", a: "ሐዲስ ዓለማየሁ", aa: "Haddis Alemayehu", l: "am", c: "new", cat: "fiction", p: 650, s: 0, n: 20, d: "The love story of Bezabih and Seble-Wongel, and the best-known novel in Amharic." },
];
export const DEMO_PASSWORD = "demo-kidora-1";
export const DEMO_PHONES = { admin: "+251900000001", sellers: ["+251900000011", "+251900000012", "+251900000013"], buyer: "+251900000021" };

/** Sample shop for local work and previews. Never run on a real site. */
export async function seedDemo(db: Db) {
  if ((await db.select().from(users).where(eq(users.phone, DEMO_PHONES.admin))).length) return;
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  await db.insert(users).values([{ phone: DEMO_PHONES.admin, name: "Demo Admin", passwordHash, role: "admin" }, { phone: DEMO_PHONES.buyer, name: "Demo Buyer", passwordHash }]);
  const sellerIds: string[] = [];
  for (const [i, s] of DEMO_SELLERS.entries()) {
    const [u] = await db.insert(users).values({ phone: DEMO_PHONES.sellers[i]!, name: s.name, passwordHash }).returning();
    const [row] = await db.insert(sellers).values({
      ...s, userId: u!.id, status: "approved", slug: `demo-${i + 1}`, countryCode: "ET", licenseNumber: "DEMO",
      payoutAccount: { method: "bank", bankName: "Demo Bank", accountName: s.name, accountNumber: "00000000" },
    }).returning();
    sellerIds.push(row!.id);
  }
  const cats = new Map((await db.select().from(categories)).map((c) => [c.slug, c.id]));
  const now = Date.now();
  await db.insert(listings).values(DEMO_BOOKS.map((b, i) => ({
    slug: `demo-${(b.ta ?? b.t).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`,
    sellerId: sellerIds[b.s]!, categoryId: cats.get(b.cat)!, status: "approved" as const, title: b.t, titleAlt: b.ta, author: b.a, authorAlt: b.aa,
    language: b.l, condition: b.c, conditionNote: b.note, description: b.d, publishedYear: b.y, price: b.p * 100, currency: "ETB", stock: b.n,
    searchText: buildSearchText([b.t, b.ta, b.a, b.aa]), createdAt: new Date(now - (DEMO_BOOKS.length - i) * 60_000),
  })));
  await db.update(paymentProviders).set({ enabled: true, config: { bankAccounts: [{ bank: "DEMO BANK (do not pay)", accountName: "Kidora Demo", accountNumber: "0000-DEMO-0000" }] } })
    .where(eq(paymentProviders.code, "bank_transfer"));
}

/** Invented orders and reviews, so the charts, ratings and "also bought" rows have something to show. */
const DEMO_READERS: { name: string; books: [slug: string, stars: number, text: string][] }[] = [
  { name: "Demo Almaz", books: [["fikir-eske-mekabir-love-unto-death", 5, "የማሳያ አስተያየት፦ ደጋግሜ የማነበው መጽሐፍ።"], ["oromay", 4, "የማሳያ አስተያየት፦ ከመጀመሪያው ገጽ ይይዛል።"], ["dertogada", 5, ""]] },
  { name: "Demo Biruk", books: [["fikir-eske-mekabir-love-unto-death", 5, "Demo review: the copy arrived clean and well wrapped."], ["a-history-of-modern-ethiopia-1855-1991", 4, "Demo review: clear and even-handed."]] },
  { name: "Demo Chaltu", books: [["the-shadow-king", 4, "Demo review: slow start, unforgettable end."], ["fikir-eske-mekabir-love-unto-death", 4, ""], ["godaannisa", 5, "Demo review: found it here after years of looking."]] },
  { name: "Demo Dawit", books: [["dertogada", 3, "Demo review: fun, a little long."], ["oromay", 5, "Demo review: read it in two nights."], ["the-shadow-king", 5, ""]] },
  { name: "Demo Eden", books: [["silly-mammo", 5, "Demo review: my children ask for it every evening."], ["the-emperor-s-birds", 4, ""], ["a-history-of-modern-ethiopia-1855-1991", 5, ""]] },
];

export async function seedDemoActivity(db: Db) {
  if ((await db.select().from(users).where(eq(users.name, DEMO_READERS[0]!.name))).length) return;
  const [admin] = await db.select().from(users).where(eq(users.phone, DEMO_PHONES.admin));
  const [buyer] = await db.select().from(users).where(eq(users.phone, DEMO_PHONES.buyer));
  const books = new Map((await db.select().from(listings)).map((b) => [b.slug, b]));
  const [bole] = await db.select().from(locations).where(eq(locations.slug, "bole"));
  const { nodes, rates } = await loadDelivery(db, "ETB");
  for (const [i, r] of DEMO_READERS.entries()) {
    const phone = `+25190000003${i}`;
    const [reader] = await db.insert(users).values({ phone, name: r.name, passwordHash: buyer!.passwordHash }).returning();
    const lines = r.books.map(([slug]) => books.get(`demo-${slug}`)!);
    const itemsTotal = lines.reduce((n, b) => n + b.price, 0);
    const fee = quoteDelivery(findRate(bole!.id, nodes, rates)!, itemsTotal, new Set(lines.map((b) => b.sellerId)).size).fee;
    const order = await placeOrder(db, {
      idempotencyKey: randomUUID(), userId: reader!.id, isAdmin: false, lines: lines.map((b) => ({ listingId: b.id, quantity: 1 })), recipientName: r.name, recipientPhone: phone,
      locationId: bole!.id, addressLine: "Demo address", landmark: null, provider: "cod", expectedTotal: itemsTotal + fee, locale: "en",
    });
    for (const s of await db.select().from(shipments).where(eq(shipments.orderId, order.id))) {
      for (const to of ["confirmed", "shipped", "delivered"] as const) await advanceShipment(db, s.id, to, { userId: admin!.id, as: "admin" });
    }
    for (const [j, [, stars, text]] of r.books.entries()) await saveReview(db, reader!.id, lines[j]!.id, stars, text);
  }
}
