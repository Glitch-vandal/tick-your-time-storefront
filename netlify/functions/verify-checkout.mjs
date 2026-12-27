const YOCO_CHECKOUTS_URL = "https://payments.yoco.com/api/checkouts";

function respond(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: JSON.stringify(body),
  };
}

export async function handler(event) {
  if (event.httpMethod !== "GET") {
    return respond(405, { message: "Use GET to verify checkout." });
  }

  const secretKey = process.env.YOCO_SECRET_KEY;
  if (!secretKey) return respond(503, { message: "Payment verification is not configured." });

  const checkoutId = event.queryStringParameters?.checkoutId;
  if (typeof checkoutId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(checkoutId)) {
    return respond(400, { message: "A valid Yoco checkout ID is required." });
  }

  let yocoResponse;
  try {
    yocoResponse = await fetch(`${YOCO_CHECKOUTS_URL}/${encodeURIComponent(checkoutId)}`, {
      headers: { Authorization: `Bearer ${secretKey}`, Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });
  } catch (error) {
    console.error("Yoco verification request failed:", error.name);
    return respond(error.name === "TimeoutError" ? 504 : 502, {
      message: "Could not verify the payment with Yoco. Please refresh or contact support.",
    });
  }

  let checkout;
  try {
    checkout = await yocoResponse.json();
  } catch {
    console.error("Yoco returned a non-JSON verification response:", yocoResponse.status);
    return respond(502, { message: "Yoco returned an unexpected verification response." });
  }

  if (!yocoResponse.ok) {
    console.error("Yoco verification rejected:", yocoResponse.status);
    return respond(502, { message: "Yoco could not verify this payment yet." });
  }

  const metadata = checkout?.metadata ?? {};
  const amountFields = ["regularSubtotalCents", "discountCents", "shippingCents"];
  const amounts = amountFields.map((key) => (
    typeof metadata[key] === "string" && /^\d+$/.test(metadata[key]) ? Number(metadata[key]) : NaN
  ));
  const [regularSubtotalCents, discountCents, shippingCents] = amounts;
  if (
    checkout.currency !== "ZAR"
    || !Number.isInteger(checkout.amount)
    || amounts.some((amount) => !Number.isSafeInteger(amount))
    || checkout.amount !== regularSubtotalCents - discountCents + shippingCents
    || typeof metadata.orderRef !== "string"
  ) {
    console.error("Yoco checkout amount or metadata did not match the TYT order.");
    return respond(502, { message: "The payment details could not be matched to this order." });
  }

  return respond(200, {
    status: checkout.status,
    orderRef: metadata.orderRef,
    amount: checkout.amount,
    currency: checkout.currency,
  });
}
