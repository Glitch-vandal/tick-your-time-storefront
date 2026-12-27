# Tick Your Time Storefront — Handoff

## Brand and product decisions

- Brand: Tick Your Time Ltd; line: “Own the Moment”.
- Drop 01: Forest Green heavyweight tee + swaggy shorts Founder’s Set.
- Tee: 250 GSM combed cotton jersey. Shorts: 380 GSM cotton loopback French terry.
- Sizes currently offered: M and L.
- Reference set price: R850. The 25% two-piece offer gives R637.50 before delivery.
- Delivery options: PUDO locker R65; Courier Guy door delivery R99.
- TYT product mark and forest-green product photo are in `assets/`.

## Current implementation

- Responsive static storefront with saved cart, size quantities, delivery totals, and 25% discount.
- Netlify Functions create hosted Yoco checkouts and verify a returned payment with Yoco.
- Card data is handled by Yoco; the site does not store card details.
- Checkout and pricing tests: `node --test tests/*.test.mjs`.
- Code is in this private GitHub repository's `main` branch.

## To finish before launch

1. Connect the repository to Netlify and deploy from `main`; `netlify.toml` configures the static publish directory and functions.
2. Set `YOCO_SECRET_KEY` to a Yoco test secret and `SITE_URL` to the deployed HTTPS origin in Netlify environment variables. Never commit or share the real key.
3. Confirm the checkout payload and success/cancel/failure redirect parameters with Yoco's current official API documentation or support.
4. Run end-to-end test payments in Yoco test mode. Verify cart quantities, sizes, discount, shipping, Yoco status verification, failed/cancelled returns, and order details.
5. Confirm live prices, delivery terms, stock and fulfillment process. Current project has no separate orders database or merchant order dashboard; paid checkout details are attached as Yoco metadata.
6. Publish business contact, delivery, returns/refunds, privacy, and terms information.
7. Switch to a Yoco live secret only after test checkout and fulfillment are confirmed.
