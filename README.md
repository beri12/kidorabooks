# Kidora Books

A marketplace for new, used and rare books in Ethiopia. Amharic and English, prices in birr, built for phones first.

## Run it

```bash
npm install
npm run setup   # creates the database and a demo shop
npm run dev     # http://localhost:3000
```

No database to install: development uses an embedded Postgres in `.data/`. Demo accounts (password `demo-kidora-1`):
admin `0900000001`, sellers `0900000011`–`13`, buyer `0900000021`. Demo sellers, prices and stock are invented.

## Status

| Requirement | State |
|---|---|
| Amharic and English, language switcher | Done. **A native speaker should review the Amharic** (`src/i18n/am.ts`, `admin.ts`). |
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
| Ready for more countries and currencies | Database yes; see the end of docs/PAYMENTS.md for what still needs code |

Not built: SMS codes and notifications, password reset, reviews and ratings, courier integration, splitting a cancelled order by parcel.

## Deploy

1. Create a Postgres database and set `DATABASE_URL`, `APP_URL` (HTTPS) and `CRON_SECRET`. See `.env.example`.
2. Run the migrations, load the reference data (not the demo), and create your admin:

```bash
npm run db:migrate && npm run db:seed
```

```bash
ADMIN_PASSWORD='at least 12 characters' npm run admin:create -- 0911234567 "Your Name"
```

3. `npm run build && npm start`
4. Call `/api/cron/expire` every 15 minutes with `Authorization: Bearer $CRON_SECRET`. It confirms late Telebirr payments
   and puts unpaid books back on sale.
5. In Admin: set delivery fees, commission and your bank account, then turn on bank transfer.

Put the app behind a proxy that sets `X-Forwarded-For` itself; rate limits rely on it.

## Code map

- `src/lib/orders.ts`, `ledger.ts`: the rules for money and stock. Start here.
- `src/payments/`: one file per provider, and who may be offered what
- `src/db/schema.ts`: tables and constraints. After a change: `npm run db:generate -- --name what_changed`
- `src/lib/tibeb.ts`: the woven pattern behind covers, bands and progress bars
- `src/app/actions/`: every write, each checking permissions itself

`npm test` runs the domain tests on the embedded database. Point `DATABASE_URL` at an **empty** Postgres database to run
them there too, which also exercises real concurrent connections.
