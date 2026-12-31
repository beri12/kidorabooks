# Payments: what really works

| Method | Implemented | Sandbox-tested | Production-ready | What is missing |
|---|---|---|---|---|
| Cash on delivery | Yes | Not applicable | Yes | Nothing. Staff confirm the cash on delivery. |
| Bank transfer | Yes, checked by hand | Not applicable | Yes, once you add a real account | No automatic matching with bank statements. |
| Telebirr (H5 web checkout) | Yes | **No** | **No** | Merchant credentials, then one real sandbox payment. |
| CBE Birr | **No** | **No** | **No** | CBE's merchant API specification, then code. |

Admin → Payment methods shows this status live, computed in `src/payments/`. The code enforces it:

- A method that is not implemented or not configured cannot be turned on or used, even by editing the database row.
- Telebirr in **sandbox** mode is never offered to customers on a deployed site, only to admins.
- Telebirr in **production** mode is refused until an admin records the transaction ID of a real sandbox payment.

## Telebirr

Code: `src/payments/telebirr.ts`. Flow: fabric token → signed `preOrder` → redirect → signed callback → `queryOrder`.

**Caveat.** The official documentation site was not reachable while this was written. The wire format (fields,
RSA-PSS signing with a 32-byte salt, hosts) was cross-checked against a published open-source client,
`@melakudemeke/telebirr-js` 3.4.1. `tests/telebirr.test.ts` uses a local fake gateway: it proves our signing,
parsing and failure handling are consistent, **not** that Ethio telecom accepts them.

Safety rules already in place: a callback is only a hint, and the payment is confirmed by asking Telebirr directly; amount
and currency must match the order; settling twice is harmless; money that arrives for a cancelled order is flagged for refund.

To go live:

1. Get sandbox credentials from Ethio telecom and set every `TELEBIRR_*` variable in `.env.example`, with `TELEBIRR_ENV=sandbox`.
2. Set `APP_URL` to a public HTTPS address. Telebirr must be able to reach `/api/payments/telebirr/notify`.
3. Turn Telebirr on in Admin → Payment methods and pay for an order while signed in as an admin.
4. Check a success, a cancelled payment, and a payment where you close the page before returning.
5. Record the transaction ID on the same admin page, then switch to production credentials and `TELEBIRR_ENV=production`.

Their gateway is reported to serve an incomplete TLS chain. If you see `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, add the missing
intermediate certificate with `NODE_EXTRA_CA_CERTS`. Never turn verification off.

Refunds are recorded in the app but sent by hand. The Telebirr refund API is not wired up.

## CBE Birr

No public merchant API documentation was found, so `cbe_birr` is a reserved slot with no code behind it. When CBE
gives you the specification, implement `PaymentProvider` (`src/payments/types.ts`) and register it.

## Adding a provider or country

1. Implement `PaymentProvider` and add it to `PROVIDERS` in `src/payments/registry.ts`.
2. Insert a `payment_providers` row with the countries and currencies it serves.
3. Add its name to the dictionaries in `src/i18n/`.

Orders, payments, commission, delivery and the seller ledger store a currency code beside integer minor units. Countries,
currencies and locations are rows. Two things would still need code: the storefront currently asks for `ET`/`ETB` (the
domain functions take both as parameters), and each new country needs a phone rule in `src/lib/phone.ts`.
