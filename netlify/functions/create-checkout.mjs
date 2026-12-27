import { randomUUID } from "node:crypto";
import { calculateOrder, DELIVERY_OPTIONS, formatRand } from "../../src/pricing.mjs";

const YOCO_CHECKOUTS_URL = "https://payments.yoco.com/api/checkouts";
const MAX_FIELD_LENGTH = 300;

function respond(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: JSON.stringify(body),
  };
}

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function siteOrigin(value) {
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "https:" || ["localhost", "127.0.0.1"].includes(parsed.hostname)) {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

export async function handler(event) {
  if (event.httpMethod !== "POST") {
    return respond(405, { message: "Use POST to start checkout." });
  }

  const secretKey = process.env.YOCO_SECRET_KEY;
  const origin = siteOrigin(process.env.SITE_URL || process.env.URL);
  if (!secretKey || !origin) {
    return respond(503, { message: "Checkout is not configured yet. Please try again later." });
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "");
  } catch {
    return respond(400, { message: "Checkout request was not valid JSON." });
  }

  const customer = payload?.customer ?? {};
  const name = cleanText(customer.name);
  const email = cleanText(customer.email).toLowerCase();
  const phone = cleanText(customer.phone);
  const destination = cleanText(payload?.destination);
  const deliveryMethod = payload?.deliveryMethod;

  if (name.length < 2 || name.length > 80) return respond(400, { message: "Enter the recipient’s name (2–80 characters)." });
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return respond(400, { message: "Enter a valid email address." });
  }
  const phoneDigits = phone.replace(/\D/g, "");
  if (!/^[+0-9()\s-]{7,24}$/.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
    return respond(400, { message: "Enter a valid phone number." });
  }
  if (destination.length < 4 || destination.length > MAX_FIELD_LENGTH) {
    return respond(400, { message: "Enter a delivery address or PUDO locker (4–300 characters)." });
  }
  if (!Object.hasOwn(DELIVERY_OPTIONS, deliveryMethod)) {
    return respond(400, { message: "Choose PUDO locker or Courier Guy delivery." });
  }

  let order;
  try {
    order = calculateOrder(payload.items, deliveryMethod);
  } catch (error) {
    return respond(400, { message: error.message });
  }

  const orderRef = `TYT-${randomUUID()}`;
  const itemsSummary = order.items.map(({ size, quantity }) => `Set ${size} x${quantity}`).join(", ");
  const metadata = {
    orderRef,
    items: itemsSummary,
    deliveryMethod: DELIVERY_OPTIONS[deliveryMethod].label,
    deliveryDestination: destination,
    recipientName: name,
    recipientEmail: email,
    recipientPhone: phone,
    regularSubtotalCents: String(order.regularSubtotalCents),
    discountCents: String(order.discountCents),
    shippingCents: String(order.shippingCents),
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  let yocoResponse;
  try {
    yocoResponse = await fetch(YOCO_CHECKOUTS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": orderRef,
      },
      body: JSON.stringify({
        amount: order.totalCents,
        currency: "ZAR",
        successRedirectUrl: `${origin}/?payment=success`,
        cancelRedirectUrl: `${origin}/?payment=cancelled`,
        failureRedirectUrl: `${origin}/?payment=failed`,
        description: `TYT Founder’s Set — ${itemsSummary}`,
        metadata,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    console.error("Yoco checkout request failed:", error.name);
    return respond(error.name === "AbortError" ? 504 : 502, {
      message: error.name === "AbortError"
        ? "Yoco checkout timed out. Please try again."
        : "Could not reach Yoco checkout. Please try again.",
    });
  } finally {
    clearTimeout(timeout);
  }

  let checkout;
  try {
    checkout = await yocoResponse.json();
  } catch {
    console.error("Yoco returned a non-JSON checkout response:", yocoResponse.status);
    return respond(502, { message: "Yoco returned an unexpected response. Please try again." });
  }

  if (!yocoResponse.ok) {
    console.error("Yoco checkout rejected:", yocoResponse.status);
    return respond(502, { message: "Yoco could not start this payment. Please try again." });
  }
  if (typeof checkout?.id !== "string" || typeof checkout?.redirectUrl !== "string" || !checkout.redirectUrl.startsWith("https://")) {
    console.error("Yoco checkout response did not contain a valid redirect.");
    return respond(502, { message: "Yoco did not return a secure payment link. Please try again." });
  }

  return respond(200, {
    checkoutId: checkout.id,
    redirectUrl: checkout.redirectUrl,
    orderRef,
    amount: formatRand(order.totalCents),
  });
}
