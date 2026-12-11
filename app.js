import { db } from "./firebase.js";
import {
  collection, getDocs, query, where, addDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { publicContactEmail, currencySymbol, socialLinks } from "./firebase-config.js";
import { cloudinaryConfig } from "./cloudinary-config.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";

const functions = getFunctions(undefined, "asia-southeast1");
const submitPurchaseRequests = httpsCallable(functions, "submitPurchaseRequests");

const $ = selector => document.querySelector(selector);
const money = value => `${currencySymbol}${Number(value || 0).toLocaleString("en-PH")}`;
let vehicles = [];
let availableBuilders = [];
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
function safeContactUrl(value, allowedHosts) {
  try {
    const url = new URL(String(value || "").trim());
    return url.protocol === "https:" && allowedHosts.some(host => url.hostname === host || url.hostname.endsWith(`.${host}`)) ? url.href : "";
  } catch { return ""; }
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
    (vehicle.listingStatus || "available") === "available" &&
    (category === "all" || vehicle.category === category) &&
    `${vehicle.name} ${vehicle.style} ${vehicle.category} ${vehicle.year} ${sellerLabel(vehicle)}`
      .toLowerCase().includes(q)
  );

  if (sort === "low") list.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
  else if (sort === "high") list.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
  else list.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));

  $("#resultCount").textContent = `${String(list.length).padStart(2, "0")} LISTINGS`;
  $("#liveCars").textContent = String(vehicles.filter(v => v.active !== false && (v.listingStatus || "available") === "available").length).padStart(2, "0");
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
  if (vehicle.active === false || (vehicle.listingStatus || "available") !== "available") {
    alert("This vehicle is no longer available. Please refresh the listings.");
    return;
  }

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
      <button class="btn btn-primary cart-add-btn" id="addToCartBtn" type="button" ${((vehicle.listingStatus || "available") !== "available") ? "disabled" : ""}>${((vehicle.listingStatus || "available") !== "available") ? "CURRENTLY UNAVAILABLE" : "ADD TO CART <b>＋</b>"}</button>
      <p class="demo-note">CPM2 virtual item only. VDS does not accept or process payments. Confirm the vehicle, seller, agreed value, and handover details in-game. Buyer and seller arrange payment independently.</p>
    </div>`;

  $("#carDialog").showModal();
  $("#addToCartBtn").addEventListener("click", () => {
    if (cart.some(item => item.id === vehicle.id)) { alert("This vehicle is already in your cart."); return; }
    if (cart.length >= 10) { alert("You can submit up to 10 vehicles in one purchase request."); return; }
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
  const loader = $("#pageLoader");
  if (loader) { loader.classList.add("is-hidden"); loader.setAttribute("aria-hidden", "true"); }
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

const builderPhotoFields = [
  { id: "builderImageFront", preview: "builderFrontPreview", label: "front" },
  { id: "builderImageSide", preview: "builderSidePreview", label: "side" },
  { id: "builderImageRear", preview: "builderRearPreview", label: "rear" }
];
const MAX_CONTACT_IMAGE_SIZE = 8 * 1024 * 1024;
const CONTACT_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

async function loadAvailableBuilders() {
  const select = $("#assignedBuilderUid");
  if (!select) return;
  select.innerHTML = '<option value="">Loading available builders…</option>';
  try {
    const snap = await getDocs(query(collection(db, "builders"), where("visibility", "==", "public")));
    availableBuilders = snap.docs.map(d => ({ uid: d.id, ...d.data() }))
      .filter(b => b.active === true && b.available === true && b.role === "builder")
      .sort((a, b) => String(a.displayName || "Builder").localeCompare(String(b.displayName || "Builder")));
    select.innerHTML = '<option value="">Select a builder</option>' + availableBuilders.map(b =>
      `<option value="${safeText(b.uid)}">${safeText(b.displayName || "VDS Builder")}</option>`
    ).join("");
    $("#builderAvailabilityNote").textContent = availableBuilders.length
      ? `${availableBuilders.length} builder(s) currently available. Choose who should receive your submission.`
      : "No builders are available right now. Please check again later or choose Admin Contact.";
    select.disabled = availableBuilders.length === 0;
  } catch (error) {
    console.error("Could not load available builders:", error);
    select.innerHTML = '<option value="">Builder list unavailable</option>';
    select.disabled = true;
    $("#builderAvailabilityNote").textContent = "Builder availability could not be loaded. Please try again later.";
  }
}

function updateContactMode() {
  const isBuilder = $("#contactType").value === "builder";
  $("#builderUploadFields").classList.toggle("hidden", !isBuilder);
  $("#contactModeLabel").textContent = isBuilder ? "BUILDER CONTACT" : "ADMIN CONTACT";
  $("#interestField").classList.toggle("hidden", isBuilder);
  $("#interestSelect").required = !isBuilder;
  builderPhotoFields.forEach(field => {
    const input = $("#" + field.id);
    input.required = isBuilder;
  });
  $("#assignedBuilderUid").required = isBuilder;
  if (isBuilder) loadAvailableBuilders();
}

function resetBuilderPhotoPreviews() {
  builderPhotoFields.forEach(field => {
    const input = $("#" + field.id);
    const preview = $("#" + field.preview);
    if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
    delete preview.dataset.objectUrl;
    preview.textContent = `＋ ADD ${field.label.toUpperCase()} PHOTO`;
    input.value = "";
  });
}

builderPhotoFields.forEach(field => {
  const input = $("#" + field.id);
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    const preview = $("#" + field.preview);
    if (!file) return;
    if (!CONTACT_IMAGE_TYPES.includes(file.type) || file.size > MAX_CONTACT_IMAGE_SIZE) {
      input.value = "";
      preview.textContent = "Invalid file · choose an image up to 8 MB";
      return;
    }
    if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
    const url = URL.createObjectURL(file);
    preview.dataset.objectUrl = url;
    preview.innerHTML = `<img src="${url}" alt="${field.label} photo preview"><span>${safeText(file.name)}</span>`;
  });
});


async function uploadContactImage(file) {
  const { cloudName, uploadPreset } = cloudinaryConfig;

  // Check only whether the configuration is missing.
  if (!cloudName || !uploadPreset) {
    throw new Error(
      "Cloudinary configuration is missing. Please check cloudinary-config.js."
    );
  }

  const body = new FormData();
  body.append("file", file);
  body.append("upload_preset", uploadPreset);
  body.append("folder", "vds-builder-submissions");

  const endpoint =
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;

  const response = await fetch(endpoint, {
    method: "POST",
    body
  });

  const result = await response.json();

  if (!response.ok || !result.secure_url) {
    console.error("Cloudinary upload error:", result);
    throw new Error(
      result.error?.message || "A build photo could not be uploaded."
    );
  }

  return result.secure_url;
}

$("#contactType").addEventListener("change", updateContactMode);
updateContactMode();

function showBuilderSocialChoices(builderProfile) {
  const tiktok = safeContactUrl(builderProfile.tiktokUrl, ["tiktok.com"]);
  const discord = safeContactUrl(builderProfile.discordUrl, ["discord.com"]);
  const choices = [
    tiktok ? `<a class="btn btn-primary" href="${safeText(tiktok)}" target="_blank" rel="noopener noreferrer">CONTACT ON TIKTOK ↗</a>` : "",
    discord ? `<a class="btn btn-outline" href="${safeText(discord)}" target="_blank" rel="noopener noreferrer">CONTACT ON DISCORD ↗</a>` : ""
  ].filter(Boolean);
  $("#builderSocialChoices").innerHTML = choices.length
    ? `<article class="seller-contact-choice"><small>YOUR SELECTED BUILDER</small><h3>${safeText(builderProfile.displayName || "VDS Builder")}</h3><p class="muted">Choose which social platform you want to use to contact this builder.</p><div class="builder-social-actions">${choices.join("")}</div></article>`
    : `<article class="seller-contact-choice"><h3>${safeText(builderProfile.displayName || "VDS Builder")}</h3><p class="muted">This builder has not added a TikTok or Discord contact link yet. Your submission was still delivered to their builder dashboard.</p></article>`;
  $("#builderSocialDialog").showModal();
}

$("#inquiryForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const data = Object.fromEntries(new FormData(form).entries());
  const isBuilder = data.contactType === "builder";
  const files = builderPhotoFields.map(field => $("#" + field.id).files?.[0]).filter(Boolean);
  if (isBuilder && files.length !== 3) {
    $("#formMessage").textContent = "Please attach all three build photos: front, side and rear.";
    return;
  }
  const button = form.querySelector('button[type="submit"]');
  const status = $("#formMessage");
  button.disabled = true;
  try {
    let images = [];
    if (isBuilder) {
      button.textContent = "UPLOADING PHOTOS…";
      for (const field of builderPhotoFields) {
        const file = $("#" + field.id).files[0];
        if (!CONTACT_IMAGE_TYPES.includes(file.type) || file.size > MAX_CONTACT_IMAGE_SIZE) {
          throw new Error(`The ${field.label} photo must be JPG, PNG, WEBP or GIF and no larger than 8 MB.`);
        }
        images.push(await uploadContactImage(file));
      }
    }
    button.textContent = "SENDING…";
    const interest = isBuilder ? "Builder contact / build submission" : data.interest;
    const selectedBuilder = isBuilder ? availableBuilders.find(b => b.uid === data.assignedBuilderUid) : null;
    if (isBuilder && (!selectedBuilder || selectedBuilder.active !== true || selectedBuilder.available !== true)) {
      throw new Error("That builder is no longer available. Refresh the builder list and choose another builder.");
    }
    await addDoc(collection(db, "inquiries"), {
      name: data.name.trim(), email: data.email.trim(), interest,
      contactType: isBuilder ? "builder" : "admin",
      assignedBuilderUid: selectedBuilder?.uid || null,
      assignedBuilderName: selectedBuilder?.displayName || null,
      images,
      message: data.message.trim(), status: "new",
      source: new URLSearchParams(location.search).get("utm_source") || "website",
      createdAt: serverTimestamp()
    });
    await recordEvent("inquiry_submitted", { interest });
    status.textContent = isBuilder
      ? `Your build submission and three photos were sent to ${selectedBuilder.displayName || "your selected builder"}.`
      : "Thanks! Your message has been sent to the VDS admin inbox.";
    form.reset();
    resetBuilderPhotoPreviews();
    updateContactMode();
    if (isBuilder && selectedBuilder) showBuilderSocialChoices(selectedBuilder);
  } catch (error) {
    console.error("Contact form submission failed:", error);
    status.textContent = error.message || `We couldn't submit your message. Please email ${publicContactEmail} directly.`;
  } finally {
    button.disabled = false;
    button.innerHTML = 'SEND MESSAGE <b>↗</b>';
  }
});

$("#builderSocialClose").addEventListener("click", () => $("#builderSocialDialog").close());
$("#builderSocialDone").addEventListener("click", () => $("#builderSocialDialog").close());
$("#builderSocialDialog").addEventListener("click", event => {
  if (event.target === $("#builderSocialDialog")) $("#builderSocialDialog").close();
});

$("#cartOpen").addEventListener("click", () => { updateCartUI(); $("#cartDialog").showModal(); });
$("#cartClose").addEventListener("click", () => $("#cartDialog").close());
$("#cartDialog").addEventListener("click", event => { if (event.target === $("#cartDialog")) $("#cartDialog").close(); });
function showSellerContactChoices(sellers) {
  const container = $("#sellerContactChoices");
  container.innerHTML = sellers.map(seller => {
    const messenger = safeContactUrl(seller.sellerMessenger, ["m.me", "messenger.com"]);
    const discord = safeContactUrl(seller.sellerDiscord, ["discord.gg", "discord.com"]);
    const methods = [
      messenger ? `<a class="btn btn-primary" href="${safeText(messenger)}" target="_blank" rel="noopener noreferrer">OPEN MESSENGER ↗</a>` : "",
      discord ? `<a class="btn btn-outline" href="${safeText(discord)}" target="_blank" rel="noopener noreferrer">OPEN DISCORD ↗</a>` : ""
    ].filter(Boolean).join("");
    return `<article class="seller-contact-choice"><small>SELLER / ${safeText(seller.vehicleName)}</small><h3>${safeText(seller.sellerName)}</h3>${methods || `<p class="muted">This seller has not added a Messenger or Discord link yet. Use the seller's email or phone from the vehicle listing.</p>`}</article>`;
  }).join("");
  $("#sellerContactDialog").showModal();
}
// Selecting a seller contact platform opens the destination in a new tab and closes the contact form.
$("#sellerContactChoices").addEventListener("click", event => {
  if (event.target.closest("a[href]")) $("#sellerContactDialog").close();
});
$("#sellerContactClose").addEventListener("click", () => $("#sellerContactDialog").close());
$("#sellerContactDone").addEventListener("click", () => $("#sellerContactDialog").close());
$("#sellerContactDialog").addEventListener("click", event => { if (event.target === $("#sellerContactDialog")) $("#sellerContactDialog").close(); });

$("#cartForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!cart.length) return;
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const data = Object.fromEntries(new FormData(form).entries());
  const button = $("#cartSubmit"), status = $("#cartMessage");
  button.disabled = true; button.textContent = "SUBMITTING…";
  try {
    const response = await submitPurchaseRequests({
      vehicleIds: cart.map(item => String(item.id)),
      buyerName: data.buyerName.trim(),
      buyerEmail: data.buyerEmail.trim(),
      buyerPhone: data.buyerPhone.trim(),
      buyerMessage: data.buyerMessage.trim()
    });
    const sellersToContact = response.data.requests || [];
    cart = []; saveCart(); updateCartUI(); form.reset(); $("#cartDialog").close();
    await loadCars();
    showSellerContactChoices(sellersToContact);
  } catch (error) {
    console.error(error); status.textContent = error.message || "Could not submit the request. Please try again.";
  } finally { button.disabled = !cart.length; button.textContent = "SUBMIT FORM ↗"; }
});
updateCartUI();
recordEvent("page_view");
loadCars();
