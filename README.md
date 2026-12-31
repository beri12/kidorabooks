# Kidora Books

A marketplace for new, used and rare books in Ethiopia. Amharic and English, prices in birr, built for phones first.

## Run it

You need Node 22.12 or newer, and Docker for PostgreSQL.

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
docker compose up -d --wait   # PostgreSQL on port 5432
```

```bash
npm run setup                 # tables, reference data and a demo shop
```

```bash
npm run dev                   # website on :3000, API on :4000
```

No Docker? Leave `DATABASE_URL` empty in `.env` and development runs an embedded Postgres instead. Any PostgreSQL 14+ works.

Demo accounts (password `demo-kidora-1`): admin `0900000001`, sellers `0900000011`–`13`, buyer `0900000021`.
Demo sellers, prices, stock, orders and reviews are invented.

## How it fits together

```
browser ── apps/web (Next.js) ── apps/api (NestJS) ── PostgreSQL
                    └── packages/shared: types, money, phone and delivery rules ──┘
```

The website has no database access. It calls the API with the visitor's session, and the API decides what they may do.
Browsers can reach only a few API paths through the website: search suggestions, book cards, files, payment callbacks and health.

## Status

| Requirement | State |
|---|---|
| Amharic and English, language switcher | Done. **A native speaker should review the Amharic** (`apps/web/src/i18n/am.ts`, `admin.ts`). |
| Birr as main currency | Done |
| Telebirr | Code written, **not sandbox-tested**, off by default. See [docs/PAYMENTS.md](docs/PAYMENTS.md). |
| CBE Birr | **Not implemented**: no public API specification |
| Bank transfer, cash on delivery | Done. Staff confirm both by hand. |
| +251 phone numbers | Done for Ethio telecom (09) and Safaricom (07). **Numbers are not verified by SMS.** |
| Addis Ababa and regional addresses | Done: 11 sub-cities, 13 regions and cities, plus "another town" |
| Sellers: bookstore, individual, publisher, author | Done, with ID upload and admin approval |
| New, used and rare; filters by language, condition, category, price | Done. Search treats ሀ/ሐ/ኀ, ሰ/ሠ, አ/ዐ and ጸ/ፀ as the same letter. |
| Commission | Done: default, seller type, category or single seller. Frozen per order. |
| Payouts | Done: hold period, minimum, approval, ledger. The money itself is sent by hand. |
| Delivery fees by location | Done. **The seeded fees are placeholders**: set yours in Admin → Delivery. |
| Mobile checkout | Done: three steps, no account needed |
| Reviews and ratings | Done. Only a buyer whose order was delivered can review. |
| Search suggestions, saved books, best sellers, bought together, recently viewed | Done |
| Ready for more countries and currencies | Database yes; see the end of docs/PAYMENTS.md for what still needs code |

Not built: SMS codes and notifications, password reset, courier integration, splitting a cancelled order by parcel.

## Deploy

1. Create a Postgres database and set `DATABASE_URL`, `APP_URL` (HTTPS), `API_URL` and `INTERNAL_API_KEY`. See `.env.example`.
2. Run the migrations, load the reference data (not the demo), and create your admin:

```bash
npm run db:migrate && npm run db:seed
```

```bash
ADMIN_PASSWORD='at least 12 characters' npm run admin:create -- 0911234567 "Your Name"
```

3. `npm run build && npm start` runs both apps. To host them apart, use `npm start -w @kidora/api` and `npm start -w @kidora/web`.
   The API needs a host that keeps running: every 10 minutes it confirms late Telebirr payments and puts unpaid books back on sale.
4. In Admin: set delivery fees, commission and your bank account, then turn on bank transfer.

Put the website behind a proxy that sets `X-Forwarded-For` itself; rate limits rely on it.

## Code map

- `apps/api/src/domain/orders.ts`, `ledger.ts`: the rules for money and stock. Start here.
- `apps/api/src/{auth,catalog,orders,seller,admin,payments}/`: HTTP controllers. `common/http.ts` holds access checks and input validation.
- `apps/api/src/payments/`: one file per provider, and who may be offered what
- `apps/api/src/db/schema.ts`: tables and constraints. After a change: `npm run db:generate -- --name what_changed`
- `apps/web/src/app/actions/`: every write from the website. Thin: each calls the API.
- `apps/web/src/lib/tibeb.ts`: the woven pattern behind covers, bands and progress bars

`npm test` runs both apps' tests on the embedded database. To use a real server, point `DATABASE_URL` at an **empty**
database and run one file, for example `npm test -w @kidora/api -- test/orders.test.ts`. That also exercises real concurrent connections.
