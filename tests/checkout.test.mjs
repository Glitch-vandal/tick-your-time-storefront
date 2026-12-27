import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { handler as createCheckout } from "../netlify/functions/create-checkout.mjs";
import { handler as verifyCheckout } from "../netlify/functions/verify-checkout.mjs";
import { calculateOrder, formatRand } from "../src/pricing.mjs";

const originalFetch = globalThis.fetch;
const originalSecret = process.env.YOCO_SECRET_KEY;
const originalSiteUrl = process.env.SITE_URL;

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalSecret === undefined) delete process.env.YOCO_SECRET_KEY;
  else process.env.YOCO_SECRET_KEY = originalSecret;
  if (originalSiteUrl === undefined) delete process.env.SITE_URL;
  else process.env.SITE_URL = originalSiteUrl;
});

function event(method, body, queryStringParameters = {}) {
  return {
    httpMethod: method,
    body: body === undefined ? undefined : JSON.stringify(body),
    queryStringParameters,
  };
}

function checkoutRequest(overrides = {}) {
  return {
    items: [{ size: "M", quantity: 1 }],
    deliveryMethod: "pudo",
    destination: "Pretoria Central PUDO locker",
    customer: { name: "TYT Customer", email: "customer@example.com", phone: "+27123456789" },
    ...overrides,
  };
}

function responseBody(response) {
  return JSON.parse(response.body);
}

test("calculates the two-piece offer and delivery in cents", () => {
  const order = calculateOrder([{ size: "M", quantity: 1 }], "pudo");
  assert.equal(order.regularSubtotalCents, 85000);
  assert.equal(order.discountCents, 21250);
  assert.equal(order.shippingCents, 6500);
  assert.equal(order.totalCents, 70250);
  assert.equal(formatRand(order.totalCents), "R702.50");
});

test("rejects invalid sizes and quantities above the checkout limit", () => {
  assert.throws(() => calculateOrder([{ size: "XL", quantity: 1 }]), /size M or L/);
  assert.throws(() => calculateOrder([{ size: "M", quantity: 6 }]), /maximum of 5/);
});

test("does not create Yoco checkout until the server secret is configured", async () => {
  delete process.env.YOCO_SECRET_KEY;
  process.env.SITE_URL = "https://tyt.example";
  const result = await createCheckout(event("POST", checkoutRequest()));
  assert.equal(result.statusCode, 503);
  assert.match(responseBody(result).message, /not configured/);
});

test("creates a server-priced Yoco checkout with order and delivery metadata", async () => {
  process.env.YOCO_SECRET_KEY = "test-secret-placeholder";
  process.env.SITE_URL = "https://tyt.example/";
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "https://payments.yoco.com/api/checkouts");
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, "Bearer test-secret-placeholder");
    assert.ok(options.headers["Idempotency-Key"].startsWith("TYT-"));
    const request = JSON.parse(options.body);
    assert.equal(request.amount, 70250);
    assert.equal(request.currency, "ZAR");
    assert.equal(request.successRedirectUrl, "https://tyt.example/?payment=success");
    assert.equal(request.metadata.deliveryMethod, "PUDO locker");
    assert.equal(request.metadata.shippingCents, "6500");
    assert.equal(Object.keys(request.metadata).length, 10);
    return new Response(JSON.stringify({
      id: "checkout_123",
      redirectUrl: "https://checkout.yoco.com/checkout_123",
    }), { status: 201 });
  };

  const result = await createCheckout(event("POST", checkoutRequest()));
  const body = responseBody(result);
  assert.equal(result.statusCode, 200);
  assert.equal(body.checkoutId, "checkout_123");
  assert.equal(body.amount, "R702.50");
  assert.equal(body.redirectUrl, "https://checkout.yoco.com/checkout_123");
});

test("rejects invalid cart data before calling Yoco", async () => {
  process.env.YOCO_SECRET_KEY = "test-secret-placeholder";
  process.env.SITE_URL = "https://tyt.example";
  globalThis.fetch = async () => {
    throw new Error("Yoco must not be called for invalid cart data");
  };

  const result = await createCheckout(event("POST", checkoutRequest({
    items: [{ size: "XL", quantity: 1 }],
  })));
  assert.equal(result.statusCode, 400);
  assert.match(responseBody(result).message, /size M or L/);
});

test("verifies the paid amount against the server-created order metadata", async () => {
  process.env.YOCO_SECRET_KEY = "test-secret-placeholder";
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "https://payments.yoco.com/api/checkouts/checkout_123");
    assert.equal(options.headers.Authorization, "Bearer test-secret-placeholder");
    return new Response(JSON.stringify({
      id: "checkout_123",
      status: "completed",
      amount: 70250,
      currency: "ZAR",
      metadata: {
        orderRef: "TYT-123",
        regularSubtotalCents: "85000",
        discountCents: "21250",
        shippingCents: "6500",
      },
    }), { status: 200 });
  };

  const result = await verifyCheckout(event("GET", undefined, { checkoutId: "checkout_123" }));
  assert.equal(result.statusCode, 200);
  assert.deepEqual(responseBody(result), {
    status: "completed",
    orderRef: "TYT-123",
    amount: 70250,
    currency: "ZAR",
  });
});

test("refuses a checkout whose paid amount does not match the order", async () => {
  process.env.YOCO_SECRET_KEY = "test-secret-placeholder";
  globalThis.fetch = async () => new Response(JSON.stringify({
    status: "completed",
    amount: 1,
    currency: "ZAR",
    metadata: {
      orderRef: "TYT-123",
      regularSubtotalCents: "85000",
      discountCents: "21250",
      shippingCents: "6500",
    },
  }), { status: 200 });

  const result = await verifyCheckout(event("GET", undefined, { checkoutId: "checkout_123" }));
  assert.equal(result.statusCode, 502);
  assert.match(responseBody(result).message, /could not be matched/);
});
