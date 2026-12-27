export const SET_PRICE_CENTS = 85000;
export const SET_DISCOUNT_RATE = 0.25;
export const MAX_CART_QUANTITY = 5;

export const DELIVERY_OPTIONS = Object.freeze({
  pudo: { label: "PUDO locker", feeCents: 6500 },
  courier: { label: "Courier Guy door delivery", feeCents: 9900 },
});

export function calculateOrder(items, deliveryMethod = null) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Add at least one Founder’s Set to your bag.");
  }
  if (deliveryMethod !== null && !Object.hasOwn(DELIVERY_OPTIONS, deliveryMethod)) {
    throw new Error("Choose a valid delivery option.");
  }

  const quantitiesBySize = new Map();
  for (const item of items) {
    if (!item || !["M", "L"].includes(item.size)) {
      throw new Error("Choose size M or L for every set.");
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new Error("Set quantities must be whole numbers greater than zero.");
    }
    const quantity = (quantitiesBySize.get(item.size) ?? 0) + item.quantity;
    quantitiesBySize.set(item.size, quantity);
  }

  const quantity = [...quantitiesBySize.values()].reduce((sum, value) => sum + value, 0);
  if (quantity > MAX_CART_QUANTITY) {
    throw new Error(`A maximum of ${MAX_CART_QUANTITY} sets can be ordered per checkout.`);
  }

  const normalizedItems = [...quantitiesBySize].map(([size, itemQuantity]) => ({ size, quantity: itemQuantity }));
  const regularSubtotalCents = SET_PRICE_CENTS * quantity;
  const discountCents = Math.round(regularSubtotalCents * SET_DISCOUNT_RATE);
  const shippingCents = deliveryMethod ? DELIVERY_OPTIONS[deliveryMethod].feeCents : 0;

  return {
    items: normalizedItems,
    quantity,
    regularSubtotalCents,
    discountCents,
    shippingCents,
    totalCents: regularSubtotalCents - discountCents + shippingCents,
  };
}

export function formatRand(cents) {
  return `R${(cents / 100).toFixed(2)}`;
}
