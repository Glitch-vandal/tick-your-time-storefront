# Tick Your Time Ltd storefront

Lightweight, responsive static storefront for the Drop 01 Founder’s Set.

The storefront is static HTML/CSS/JavaScript with Netlify Functions for secure checkout. Netlify is required for payments; GitHub Pages alone cannot keep the Yoco secret key server-side.

## Current offer

The two-piece set includes one tee and one pair of shorts. The displayed reference price is R850; the 25% offer is applied to the full set, for a sale price of R637.50. Delivery is PUDO locker R65 or Courier Guy door delivery R99.

## Yoco setup

1. Connect this repository to Netlify and use the included `netlify.toml` configuration.
2. In Netlify site environment variables, set `YOCO_SECRET_KEY` to a Yoco **test** secret and `SITE_URL` to the deployed HTTPS site URL. Never put a real secret in this repository or send it in chat.
3. Use a Netlify deploy preview and Yoco test credentials to test cart changes, delivery totals, cancellation, and verified payment returns.
4. Switch to a Yoco live secret only after the merchant account and end-to-end flow are approved.

The browser sends the cart, size and delivery details to a Netlify Function. The function recalculates prices and creates a hosted Yoco checkout; card details never touch the storefront. Checkout metadata carries the order reference and fulfillment details for the merchant record. Payment return is verified server-side with Yoco before showing confirmation.

This starter has no separate orders database or fulfillment dashboard; use the Yoco checkout/transaction record and its metadata to process paid orders.

Run the pricing and checkout function tests with `node --test tests/*.test.mjs`. For local end-to-end testing, run the site with Netlify Dev so the `/.netlify/functions/*` endpoints are available.

## Files

- `index.html` — responsive storefront, size picker, cart, and checkout form.
- `src/pricing.mjs` — shared cart pricing and discount rules.
- `netlify/functions/` — Yoco checkout creation and server-side payment verification.
- `assets/` — supplied TYT mark and cropped forest-green Founder’s Set product image.
