import { db } from "./firebase.js";
import {
  collection, getDocs, query, where, addDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { publicContactEmail, currencySymbol, socialLinks } from "./firebase-config.js";

const $ = selector => document.querySelector(selector);
const money = value => `${currencySymbol}${Number(value || 0).toLocaleString("en-PH")}`;
let vehicles = [];
let cart = JSON.parse(localStorage.getItem("vdsCart") || "[]");
const saveCart = () => localStorage.setItem("vdsCart", JSON.stringify(cart));
function updateCartUI() {
  const count = $("#cartCount");
  if (count) count.textContent = String(cart.length);
  const list = $("#cartItems");
  if (!list) return;
  list.innerHTML = cart.length ? cart.map((item, index) => `<article class="cart-line"><div><b>${safeText(item.name)}</b><small>${safeText(item.sellerName)} · ${money(item.price)}</small></div><button type="button" class="small-button" data-cart-remove="${index}">REMOVE</button></article>`).join("") : `<p class="muted">Your cart is empty. Add a CPM2 build to start a purchase request.</p>`;
  list.querySelectorAll("[data-cart-remove]").forEach(button => button.addEventListener("click", () => { cart.splice(Number(button.dataset.cartRemove), 1); saveCart(); updateCartUI(); }));
  $("#cartSubmit").disabled = !cart.length;
}

function safeText(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}
function safeImageUrl(value) {
  const raw = String(value || "").trim();
  try {
    const url = new URL(raw, location.href);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}
function safeMail(value) {
  const email = String(value || "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}
function imageFor(vehicle, angle) {
  const candidates = {
    front: vehicle.imageFront || vehicle.image,
    side: vehicle.imageSide || vehicle.image,
    rear: vehicle.imageRear || vehicle.image
  };
  return safeImageUrl(candidates[angle] || vehicle.image);
}
function sellerLabel(vehicle) {
  return vehicle.sellerName?.trim() || "Seller not specified";
}

function render() {
  const q = $("#searchInput").value.trim().toLowerCase();
  const category = $("#typeFilter").value;
  const sort = $("#sortFilter").value;
  const list = vehicles.filter(vehicle =>
    vehicle.active !== false &&
    (category === "all" || vehicle.category === category) &&
    `${vehicle.name} ${vehicle.style} ${vehicle.category} ${vehicle.year} ${sellerLabel(vehicle)}`
      .toLowerCase().includes(q)
  );

  if (sort === "low") list.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
  else if (sort === "high") list.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
  else list.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));

  $("#resultCount").textContent = `${String(list.length).padStart(2, "0")} LISTINGS`;
  $("#liveCars").textContent = String(vehicles.filter(v => v.active !== false).length).padStart(2, "0");
  $("#carGrid").innerHTML = list.length ? list.map(vehicle => {
    const image = imageFor(vehicle, "front");
    return `<article class="car-card" tabindex="0" role="button" aria-label="View ${safeText(vehicle.name)}" data-id="${safeText(vehicle.id)}">
      <div class="car-image">
        ${image ? `<img src="${safeText(image)}" alt="${safeText(vehicle.name)} front view" loading="lazy">` : `<div class="car-image-placeholder">VDS / CPM2</div>`}
        <span class="car-tag">${safeText(vehicle.category || "BUILD")}</span>
        ${vehicle.featured ? `<span class="featured-tag">FEATURED</span>` : ""}
      </div>
      <div class="car-body">
        <div class="car-meta"><span>${safeText(vehicle.year || "CPM2")} / ${safeText(vehicle.style || "CUSTOM")}</span><span>VDS MARKETPLACE</span></div>
        <h3>${safeText(vehicle.name)}</h3>
        <p>${safeText(vehicle.description || "CPM2 virtual vehicle listing.")}</p>
        <div class="seller-byline">LISTED BY <strong>${safeText(sellerLabel(vehicle))}</strong></div>
        <div class="car-bottom"><strong class="price">${money(vehicle.price)}</strong><span class="view-link">VIEW CAR ↗</span></div>
      </div>
    </article>`;
  }).join("") : `<div class="empty-state">NO LISTINGS FOUND. TRY ANOTHER SEARCH.</div>`;

  $("#carGrid").querySelectorAll(".car-card").forEach(card => {
    const open = () => openDetails(card.dataset.id);
    card.addEventListener("click", open);
    card.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open();
      }
    });
  });
}

function openDetails(id) {
  const vehicle = vehicles.find(item => item.id === id);
  if (!vehicle) return;

  const angles = [
    ["front", "FRONT VIEW"],
    ["side", "SIDE VIEW"],
    ["rear", "REAR VIEW"]
  ];
  const gallery = angles.map(([key, label], index) => {
    const src = imageFor(vehicle, key);
    return `<button class="gallery-thumb ${index === 0 ? "active" : ""}" type="button" data-angle="${key}" aria-label="Show ${label.toLowerCase()}">
      ${src ? `<img src="${safeText(src)}" alt="${label}" loading="lazy">` : `<span>${label}</span>`}
      <small>${label}</small>
    </button>`;
  }).join("");
  const mainImage = imageFor(vehicle, "front");
  const email = safeMail(vehicle.sellerEmail);
  const phone = String(vehicle.sellerPhone || "").replace(/[^\d+]/g, "");
  const sellerActions = [
    email ? `<a class="btn btn-primary" href="mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Interested in " + vehicle.name + " on VDS Garage")}">EMAIL SELLER ↗</a>` : "",
    phone ? `<a class="btn btn-outline" href="tel:${safeText(phone)}">CALL SELLER</a>` : ""
  ].filter(Boolean).join("");

  $("#dialogContent").innerHTML = `
    <div class="dialog-gallery">
      ${mainImage ? `<img class="dialog-image" id="activeVehicleImage" src="${safeText(mainImage)}" alt="${safeText(vehicle.name)} front view">` : `<div class="dialog-image dialog-placeholder">VDS / CPM2</div>`}
      <div class="gallery-thumbs">${gallery}</div>
    </div>
    <div class="dialog-info">
      <span class="eyebrow">${safeText(vehicle.category || "BUILD")} / CPM2 LISTING</span>
      <h2>${safeText(vehicle.name)}</h2>
      <div class="dialog-price">${money(vehicle.price)} <small>IN-GAME DISPLAY VALUE</small></div>
      <p>${safeText(vehicle.description || "No description provided.")}</p>
      <div class="spec-grid">${[
        ["YEAR / MODEL", vehicle.year], ["POWER / SETUP", vehicle.power],
        ["DRIVETRAIN", vehicle.drive], ["TRANSMISSION", vehicle.transmission],
        ["STYLE", vehicle.style], ["CATEGORY", vehicle.category]
      ].map(([label, value]) => `<div class="spec"><small>${label}</small><b>${safeText(value || "Not specified")}</b></div>`).join("")}</div>
      <section class="seller-panel">
        <div><small>SELLER / LISTED BY</small><h3>${safeText(sellerLabel(vehicle))}</h3>
        ${email ? `<p>${safeText(email)}</p>` : ""}
        ${phone ? `<p>${safeText(vehicle.sellerPhone)}</p>` : ""}
        </div>
        ${sellerActions ? `<div class="seller-actions">${sellerActions}</div>` : `<p class="seller-unavailable">Seller contact details have not been added. Contact VDS support for assistance.</p>`}
      </section>
      <button class="btn btn-primary cart-add-btn" id="addToCartBtn" type="button">ADD TO CART <b>＋</b></button>
      <p class="demo-note">CPM2 virtual item only. VDS does not accept or process payments. Confirm the vehicle, seller, agreed value, and handover details in-game. Buyer and seller arrange payment independently.</p>
    </div>`;

  $("#carDialog").showModal();
  $("#addToCartBtn").addEventListener("click", () => {
    if (cart.some(item => item.id === vehicle.id)) { alert("This vehicle is already in your cart."); return; }
    cart.push({ id: vehicle.id, name: vehicle.name, price: Number(vehicle.price || 0), sellerName: sellerLabel(vehicle), sellerEmail: vehicle.sellerEmail || "", sellerPhone: vehicle.sellerPhone || "" });
    saveCart(); updateCartUI(); $("#carDialog").close(); $("#cartDialog").showModal();
  });
  $("#dialogContent").querySelectorAll("[data-angle]").forEach(button => {
    button.addEventListener("click", () => {
      const src = imageFor(vehicle, button.dataset.angle);
      const activeImage = $("#activeVehicleImage");
      if (src && activeImage) {
        activeImage.src = src;
        activeImage.alt = `${vehicle.name} ${button.dataset.angle} view`;
        $("#dialogContent").querySelectorAll(".gallery-thumb").forEach(item => item.classList.toggle("active", item === button));
      }
    });
  });
  recordEvent("vehicle_view", { vehicleId: id });
}

async function loadCars() {
  try {
    const snapshot = await getDocs(query(collection(db, "cars"), where("active", "==", true)));
    vehicles = snapshot.docs.map(document => ({ id: document.id, ...document.data() }));
    $("#inventoryNote").textContent = vehicles.length
      ? "CPM2 virtual listings. Contact the named seller to confirm availability and arrange any exchange directly. VDS does not collect payments."
      : "No vehicles are listed yet. Check back soon or contact VDS to submit a listing.";
  } catch (error) {
    console.error("Could not load live listings.", error);
    vehicles = [];
    $("#inventoryNote").textContent = "Live listings could not be loaded. Please refresh later or contact the site administrator.";
  }
  render();
}

async function recordEvent(type, extra = {}) {
  try {
    await addDoc(collection(db, "siteEvents"), { type, ...extra, createdAt: serverTimestamp() });
  } catch (error) {
    console.warn("Analytics event not saved", error);
  }
}

$("#searchInput").addEventListener("input", render);
$("#typeFilter").addEventListener("change", render);
$("#sortFilter").addEventListener("change", render);
$("#dialogClose").addEventListener("click", () => $("#carDialog").close());
$("#carDialog").addEventListener("click", event => {
  if (event.target === $("#carDialog")) $("#carDialog").close();
});
$("#menuToggle").addEventListener("click", () => {
  const open = $("#mainNav").classList.toggle("open");
  $("#menuToggle").setAttribute("aria-expanded", String(open));
});
$("#mainNav").querySelectorAll("a").forEach(link => link.addEventListener("click", () => $("#mainNav").classList.remove("open")));
$("#year").textContent = new Date().getFullYear();

const socialNames = { facebook: "FACEBOOK", instagram: "INSTAGRAM", tiktok: "TIKTOK", youtube: "YOUTUBE" };
$("#socialLinks").innerHTML = Object.entries(socialLinks)
  .filter(([, url]) => url)
  .map(([key, url]) => `<a href="${safeText(url)}" target="_blank" rel="noopener noreferrer">${socialNames[key]} ↗</a>`)
  .join("");

$("#inquiryForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const data = Object.fromEntries(new FormData(form).entries());
  const button = form.querySelector('button[type="submit"]');
  const status = $("#formMessage");
  button.disabled = true;
  button.textContent = "SENDING…";
  try {
    await addDoc(collection(db, "inquiries"), {
      name: data.name.trim(), email: data.email.trim(), interest: data.interest,
      message: data.message.trim(),
      status: "new",
      source: new URLSearchParams(location.search).get("utm_source") || "website",
      createdAt: serverTimestamp()
    });
    await recordEvent("inquiry_submitted", { interest: data.interest });
    status.textContent = "Thanks! Your message has been sent to the VDS admin inbox.";
    form.reset();
  } catch (error) {
    console.error(error);
    status.textContent = `We couldn't submit your message. Please email ${publicContactEmail} directly.`;
  } finally {
    button.disabled = false;
    button.innerHTML = 'SEND MESSAGE <b>↗</b>';
  }
});

$("#cartOpen").addEventListener("click", () => { updateCartUI(); $("#cartDialog").showModal(); });
$("#cartClose").addEventListener("click", () => $("#cartDialog").close());
$("#cartDialog").addEventListener("click", event => { if (event.target === $("#cartDialog")) $("#cartDialog").close(); });
$("#cartForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!cart.length) return;
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const data = Object.fromEntries(new FormData(form).entries());
  const button = $("#cartSubmit"), status = $("#cartMessage");
  button.disabled = true; button.textContent = "SUBMITTING…";
  try {
    const currentById = new Map(vehicles.map(v => [v.id, v]));
    for (const item of cart) {
      const vehicle = currentById.get(item.id);
      if (!vehicle || vehicle.active === false) throw new Error(`${item.name} is no longer available. Please refresh the listings.`);
      await addDoc(collection(db, "purchaseRequests"), {
        vehicleId: vehicle.id, vehicleName: vehicle.name, displayValue: Number(vehicle.price || 0),
        sellerName: sellerLabel(vehicle), sellerEmail: String(vehicle.sellerEmail || ""), sellerPhone: String(vehicle.sellerPhone || ""),
        sellerUid: String(vehicle.ownerUid || ""),
        buyerName: data.buyerName.trim(), buyerEmail: data.buyerEmail.trim(), buyerPhone: data.buyerPhone.trim(),
        buyerMessage: data.buyerMessage.trim(), status: "pending", createdAt: serverTimestamp()
      });
    }
    cart = []; saveCart(); updateCartUI(); form.reset();
    status.textContent = "Purchase request submitted as PENDING. The seller will be notified if email/SMS notifications are configured. No payment was made.";
  } catch (error) {
    console.error(error); status.textContent = error.message || "Could not submit the request. Please try again.";
  } finally { button.disabled = !cart.length; button.textContent = "SUBMIT REQUEST ↗"; }
});
updateCartUI();
recordEvent("page_view");
loadCars();
