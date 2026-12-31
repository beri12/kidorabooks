# Payments: what really works

| Method | Implemented | Sandbox-tested | Production-ready | What is missing |
|---|---|---|---|---|
| Cash on delivery | Yes | Not applicable | Yes | Nothing. Staff confirm the cash on delivery. |
| Bank transfer | Yes, checked by hand | Not applicable | Yes, once you add a real account | No automatic matching with bank statements. |
| Telebirr (H5 web checkout) | Yes | **No** | **No** | Merchant credentials, then one real sandbox payment. |
| CBE Birr | **No** | **No** | **No** | CBE's merchant API specification, then code. |

Admin → Payment methods shows this status live, computed in `apps/api/src/payments/`. The code enforces it:

- A method that is not implemented or not configured cannot be turned on or used, even by editing the database row.
- Telebirr in **sandbox** mode is never offered to customers on a deployed site, only to admins.
- Telebirr in **production** mode is refused until an admin records the transaction ID of a real sandbox payment.

## Telebirr

Code: `apps/api/src/payments/telebirr.ts`. Flow: fabric token → signed `preOrder` → redirect → signed callback → `queryOrder`.

**What has been checked.** The code follows Ethio telecom's
[H5 C2B guide](https://developer.ethiotelecom.et/docs/H5%20C2B%20Web%20Payment%20Integration%20Quick%20Guide): hosts, endpoints,
fields, statuses and callback. A test reproduces the guide's worked signing example and verifies its genuine signature.
Everything else in `apps/api/test/telebirr.test.ts` runs against a local fake gateway.

**What has not.** No request has ever reached the real gateway, sandbox or production.

The guide contradicts itself on the production payment page: it gives the API address where the sandbox uses
`/payment/web/paygate`. The code uses `/payment/web/paygate` for both. Ask Ethio telecom to confirm, and set
`TELEBIRR_CHECKOUT_URL` if they give you another address.

Safety rules already in place: a callback is only a hint, and the payment is confirmed by asking Telebirr directly; amount
and currency must match the order; settling twice is harmless; money that arrives for a cancelled order is flagged for refund.

To go live:

1. Get sandbox credentials from the [developer dashboard](https://developer.ethiotelecom.et/user/dashboard) and set every `TELEBIRR_*` variable in `.env.example`, with `TELEBIRR_ENV=sandbox`.
2. Set `APP_URL` to a public HTTPS address. Ask Ethio telecom to **whitelist**
   `/api/payments/telebirr/notify` on that address: their guide says callbacks are not sent otherwise.
3. Turn Telebirr on in Admin → Payment methods and pay for an order while signed in as an admin.
4. Check a success, a cancelled payment, and a payment where you close the page before returning.
5. Record the transaction ID on the same admin page, then switch to production credentials and `TELEBIRR_ENV=production`.

Their gateway is reported to serve an incomplete TLS chain. If you see `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, add the missing
intermediate certificate with `NODE_EXTRA_CA_CERTS`. Never turn verification off.

If a callback never arrives, the API asks Telebirr about open payments every 10 minutes.

Refunds are recorded in the app but sent by hand. Telebirr documents a refund API; it is not wired up.

## CBE Birr

No public merchant API documentation was found, so `cbe_birr` is a reserved slot with no code behind it. When CBE
gives you the specification, implement `PaymentProvider` (`apps/api/src/payments/types.ts`) and register it.

## Adding a provider or country

1. Implement `PaymentProvider` and add it to `PROVIDERS` in `apps/api/src/payments/registry.ts`.
2. Insert a `payment_providers` row with the countries and currencies it serves.
3. Add its name to the dictionaries in `apps/web/src/i18n/`.

Orders, payments, commission, delivery and the seller ledger store a currency code beside integer minor units. Countries,
currencies and locations are rows. Two things would still need code: the storefront currently asks for `ET`/`ETB` (the
domain functions take both as parameters), and each new country needs a phone rule in `packages/shared/src/phone.ts`.
