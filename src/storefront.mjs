import { calculateOrder, DELIVERY_OPTIONS, formatRand, SET_PRICE_CENTS } from "./pricing.mjs";

const CART_STORAGE_KEY = "tyt-founder-set-cart-v1";
const sizeDialog = document.querySelector("#sizeDialog");
const bagDialog = document.querySelector("#bagDialog");
const paymentResultDialog = document.querySelector("#paymentResultDialog");
const bagCount = document.querySelector("#bagCount");
const bagContents = document.querySelector("#bagContents");
const cartTotals = document.querySelector("#cartTotals");
const checkoutStart = document.querySelector("#checkoutStart");
const checkoutForm = document.querySelector("#checkoutForm");
const checkoutError = document.querySelector("#checkoutError");
const deliverySelect = document.querySelector("#deliveryMethod");
const destination = document.querySelector("#destination");
const destinationLabel = document.querySelector("#destinationLabel");
const payButton = document.querySelector("#payButton");
const toast = document.querySelector("#toast");
const paymentResultMessage = document.querySelector("#paymentResultMessage");
const addButton = document.querySelector("#addToBag");
let selectedSize = "";

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2600);
}

function loadCart() {
  try {
    const saved = window.localStorage.getItem(CART_STORAGE_KEY);
    return saved ? calculateOrder(JSON.parse(saved)).items : [];
  } catch (error) {
    console.error("Could not restore the saved TYT bag:", error.message);
    try {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    } catch (removeError) {
      console.error("Could not clear the invalid saved TYT bag:", removeError.message);
    }
    showToast("Your saved bag could not be restored. Please add your set again.");
    return [];
  }
}

let cart = loadCart();

function saveCart() {
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  } catch (error) {
    console.error("Could not save the TYT bag:", error.message);
    showToast("Your bag is available for this visit but could not be saved.");
  }
}

function renderCart() {
  const quantity = cart.reduce((total, item) => total + item.quantity, 0);
  bagCount.textContent = String(quantity);

  if (!quantity) {
    bagContents.innerHTML = '<p class="helper">Your bag is waiting for its first moment.</p>';
    cartTotals.innerHTML = "";
    checkoutStart.disabled = true;
    checkoutStart.hidden = false;
    checkoutForm.hidden = true;
    return;
  }

  const deliveryMethod = deliverySelect.value || null;
  const order = calculateOrder(cart, deliveryMethod);
  bagContents.innerHTML = order.items.map(({ size, quantity: itemQuantity }) => `
    <div class="cart-line">
      <div><strong>Founder’s Set · Size ${size}</strong><div class="helper">Forest Green · tee + shorts</div></div>
      <strong>${formatRand(SET_PRICE_CENTS * itemQuantity)}</strong>
      <div class="quantity-control" aria-label="Quantity for size ${size}">
        <button type="button" data-cart-action="decrease" data-size="${size}" aria-label="Remove one size ${size} set">−</button>
        <span>${itemQuantity}</span>
        <button type="button" data-cart-action="increase" data-size="${size}" aria-label="Add one size ${size} set">+</button>
      </div>
    </div>`).join("");

  const deliveryText = deliveryMethod
    ? formatRand(order.shippingCents)
    : "Choose delivery";
  cartTotals.innerHTML = `
    <div class="cart-total-row"><span>Subtotal</span><span>${formatRand(order.regularSubtotalCents)}</span></div>
    <div class="cart-total-row discount"><span>25% two-piece offer</span><span>−${formatRand(order.discountCents)}</span></div>
    <div class="cart-total-row"><span>Delivery</span><span>${deliveryText}</span></div>
    <div class="cart-total-row total"><span>Total</span><span>${formatRand(order.totalCents)}</span></div>`;
  checkoutStart.disabled = false;
}

function persistAndRender() {
  saveCart();
  renderCart();
}

function updateDestinationField() {
  const isPudo = deliverySelect.value === "pudo";
  const isCourier = deliverySelect.value === "courier";
  destinationLabel.textContent = isPudo ? "PUDO locker and area" : isCourier ? "Full delivery address" : "Delivery destination";
  destination.placeholder = isPudo
    ? "Enter the PUDO locker name and suburb"
    : isCourier
      ? "Street address, suburb, city and postal code"
      : "Choose a delivery option first";
  renderCart();
}

function setPaymentMessage(title, message) {
  const heading = document.createElement("strong");
  heading.textContent = title;
  const detail = document.createElement("p");
  detail.textContent = message;
  paymentResultMessage.replaceChildren(heading, detail);
}

document.querySelector("#year").textContent = String(new Date().getFullYear());
renderCart();

document.querySelectorAll("[data-open-size]").forEach((button) => {
  button.addEventListener("click", () => sizeDialog.showModal());
});

document.querySelectorAll("[data-close]").forEach((button) => {
  button.addEventListener("click", () => button.closest("dialog").close());
});

document.querySelectorAll("[data-size]").forEach((button) => {
  button.addEventListener("click", () => {
    selectedSize = button.dataset.size;
    document.querySelectorAll("[data-size]").forEach((option) => {
      option.setAttribute("aria-pressed", String(option === button));
    });
    addButton.disabled = false;
    addButton.style.opacity = "1";
  });
});

addButton.addEventListener("click", () => {
  if (!selectedSize) return;

  const currentQuantity = cart.reduce((total, item) => total + item.quantity, 0);
  if (currentQuantity >= 5) {
    showToast("A maximum of 5 sets can be ordered per checkout.");
    return;
  }

  const existingItem = cart.find((item) => item.size === selectedSize);
  if (existingItem) existingItem.quantity += 1;
  else cart.push({ size: selectedSize, quantity: 1 });

  checkoutForm.hidden = true;
  checkoutStart.hidden = false;
  sizeDialog.close();
  persistAndRender();
  bagDialog.showModal();
  showToast(`Size ${selectedSize} added — 25% offer applied`);
});

document.querySelector("#openBag").addEventListener("click", () => {
  renderCart();
  bagDialog.showModal();
});

bagContents.addEventListener("click", (event) => {
  const button = event.target.closest("[data-cart-action]");
  if (!button) return;

  const item = cart.find((entry) => entry.size === button.dataset.size);
  if (!item) return;
  if (button.dataset.cartAction === "increase") {
    const currentQuantity = cart.reduce((total, entry) => total + entry.quantity, 0);
    if (currentQuantity >= 5) {
      showToast("A maximum of 5 sets can be ordered per checkout.");
      return;
    }
    item.quantity += 1;
  } else {
    item.quantity -= 1;
    if (item.quantity === 0) cart = cart.filter((entry) => entry !== item);
  }
  persistAndRender();
});

checkoutStart.addEventListener("click", () => {
  if (!cart.length) return;
  checkoutStart.hidden = true;
  checkoutForm.hidden = false;
  checkoutError.textContent = "";
  deliverySelect.focus();
});

document.querySelector("#backToBag").addEventListener("click", () => {
  checkoutForm.hidden = true;
  checkoutStart.hidden = false;
});

deliverySelect.addEventListener("change", updateDestinationField);

checkoutForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  checkoutError.textContent = "";
  if (!checkoutForm.reportValidity()) return;

  const formData = new FormData(checkoutForm);
  const request = {
    items: cart,
    deliveryMethod: formData.get("deliveryMethod"),
    destination: formData.get("destination"),
    customer: {
      name: formData.get("name"),
      email: formData.get("email"),
      phone: formData.get("phone"),
    },
  };

  payButton.disabled = true;
  payButton.textContent = "CONNECTING TO YOCO…";
  try {
    const response = await fetch("/.netlify/functions/create-checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error("Checkout service returned an invalid response. Please try again later.");
    }
    if (!response.ok) throw new Error(data.message || "Yoco could not start the payment.");
    if (typeof data.redirectUrl !== "string" || !data.redirectUrl.startsWith("https://")) {
      throw new Error("Yoco did not return a secure payment link.");
    }
    window.location.assign(data.redirectUrl);
  } catch (error) {
    checkoutError.textContent = error.message || "Checkout failed. Please try again.";
    payButton.disabled = false;
    payButton.textContent = "CONTINUE TO YOCO";
  }
});

document.querySelector("#guideLink").addEventListener("click", () => sizeDialog.close());

[sizeDialog, bagDialog, paymentResultDialog].forEach((dialog) => {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
});

async function verifyReturnedPayment() {
  const query = new URLSearchParams(window.location.search);
  const paymentResult = query.get("payment");
  if (!paymentResult) return;

  paymentResultDialog.showModal();
  if (paymentResult === "cancelled" || paymentResult === "failed") {
    setPaymentMessage(
      paymentResult === "cancelled" ? "Checkout cancelled" : "Payment not completed",
      "Your bag is still saved. You can try Yoco checkout again when you’re ready.",
    );
    window.history.replaceState({}, "", window.location.pathname);
    return;
  }

  const checkoutId = query.get("checkoutId");
  if (paymentResult !== "success" || !checkoutId) {
    setPaymentMessage("Could not verify payment", "No valid Yoco checkout reference was returned. Please contact TYT before retrying.");
    window.history.replaceState({}, "", window.location.pathname);
    return;
  }

  try {
    const response = await fetch(`/.netlify/functions/verify-checkout?checkoutId=${encodeURIComponent(checkoutId)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Payment verification failed.");
    if (data.status !== "completed" || data.currency !== "ZAR") {
      setPaymentMessage("Payment is not confirmed yet", "Do not place another order yet. Refresh this page or contact TYT to confirm the payment.");
      return;
    }

    cart = [];
    saveCart();
    renderCart();
    setPaymentMessage("Payment confirmed", `Order ${data.orderRef || ""} is paid. TYT will use your checkout details to arrange delivery.`);
    window.history.replaceState({}, "", window.location.pathname);
  } catch (error) {
    setPaymentMessage("Payment verification pending", error.message || "Please contact TYT before retrying this payment.");
  }
}

verifyReturnedPayment();
