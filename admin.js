import { auth, db } from "./firebase.js";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc, query, orderBy, limit, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { currencySymbol } from "./firebase-config.js";
import { cloudinaryConfig } from "./cloudinary-config.js";

const $ = s => document.querySelector(s);
const money = n => `${currencySymbol}${Number(n || 0).toLocaleString("en-PH")}`;
const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

let currentUser = null, cars = [], inquiries = [], selectedImageFile = null, previewObjectUrl = null;

function esc(v = "") {
  return String(v).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function showError(el, msg) { el.textContent = msg; }
function friendlyError(e) {
  const map = {
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/too-many-requests": "Too many attempts. Try again later.",
    "auth/unauthorized-domain": "Add this website domain in Firebase Authentication → Settings → Authorized domains.",
    "auth/network-request-failed": "Network error. Check your connection."
  };
  return map[e.code] || e.message || "Something went wrong.";
}

$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.currentTarget, b = f.querySelector("button");
  b.disabled = true;
  showError($("#loginMessage"), "Signing in…");
  try { await signInWithEmailAndPassword(auth, f.email.value.trim(), f.password.value); }
  catch (err) { showError($("#loginMessage"), friendlyError(err)); }
  finally { b.disabled = false; }
});

onAuthStateChanged(auth, async user => {
  currentUser = user;
  if (user) {
    $("#loginPanel").classList.add("hidden");
    $("#dashboard").classList.remove("hidden");
    $("#logoutBtn").classList.remove("hidden");
    $("#signedInAs").textContent = `Signed in as ${user.email}`;
    await refreshAll();
  } else {
    $("#loginPanel").classList.remove("hidden");
    $("#dashboard").classList.add("hidden");
    $("#logoutBtn").classList.add("hidden");
  }
});
$("#logoutBtn").addEventListener("click", () => signOut(auth));
$("#refreshBtn").addEventListener("click", refreshAll);

async function refreshAll() {
  try { await Promise.all([loadInventory(), loadInquiries(), loadEvents()]); }
  catch (e) { console.error(e); alert("Could not load dashboard data. Check Firestore rules and Firebase configuration."); }
}

async function loadInventory() {
  const snap = await getDocs(collection(db, "cars"));
  cars = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  $("#metricCars").textContent = cars.filter(c => c.active !== false).length;
  $("#inventoryRows").innerHTML = cars.length ? cars.map(c => `<tr>
    <td><b>${esc(c.name)}</b><br><small>${esc(c.year || "")}</small></td>
    <td>${esc(c.category || "—")}</td><td>${money(c.price)}</td>
    <td><span class="status-pill">${c.active === false ? "HIDDEN" : "LIVE"}</span></td>
    <td><div class="row-actions">
      <button data-edit="${c.id}">EDIT</button>
      <button data-toggle="${c.id}">${c.active === false ? "PUBLISH" : "HIDE"}</button>
      <button class="danger" data-delete="${c.id}">DELETE</button>
    </div></td></tr>`).join("") :
    `<tr><td colspan="5">No builds yet. Select ADD BUILD to create your first listing.</td></tr>`;

  $("#inventoryRows").querySelectorAll("[data-edit]").forEach(b => b.onclick = () => openEditor(cars.find(c => c.id === b.dataset.edit)));
  $("#inventoryRows").querySelectorAll("[data-toggle]").forEach(b => b.onclick = async () => {
    const c = cars.find(x => x.id === b.dataset.toggle);
    await updateDoc(doc(db, "cars", c.id), { active: c.active === false, updatedAt: serverTimestamp() });
    await loadInventory();
  });
  $("#inventoryRows").querySelectorAll("[data-delete]").forEach(b => b.onclick = async () => {
    const c = cars.find(x => x.id === b.dataset.delete);
    if (confirm(`Permanently delete ${c.name}?`)) {
      await deleteDoc(doc(db, "cars", c.id));
      await loadInventory();
    }
  });
}

async function loadInquiries() {
  const snap = await getDocs(query(collection(db, "inquiries"), orderBy("createdAt", "desc"), limit(100)));
  inquiries = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  $("#metricInquiries").textContent = inquiries.length;
  $("#metricNew").textContent = inquiries.filter(i => i.status === "new").length;
  $("#inquiryList").innerHTML = inquiries.length ? inquiries.map(i => `<article class="inquiry-item">
    <h3>${esc(i.name)} <span class="status-pill">${esc((i.status || "new").toUpperCase())}</span></h3>
    <small>${i.createdAt?.toDate ? i.createdAt.toDate().toLocaleString() : "Date pending"} • ${esc(i.interest || "General")}</small>
    <p>${esc(i.message)}</p><p><a href="mailto:${encodeURIComponent(i.email)}">${esc(i.email)}</a> • Source: ${esc(i.source || "website")}</p>
    <div class="inquiry-actions">
      <select class="status-select" data-status="${i.id}">
        <option value="new" ${i.status === "new" ? "selected" : ""}>NEW</option>
        <option value="contacted" ${i.status === "contacted" ? "selected" : ""}>CONTACTED</option>
        <option value="closed" ${i.status === "closed" ? "selected" : ""}>CLOSED</option>
      </select>
      <button class="small-button" data-remove-inquiry="${i.id}">DELETE</button>
    </div></article>`).join("") : `<p class="muted">No inquiries received yet.</p>`;

  $("#inquiryList").querySelectorAll("[data-status]").forEach(s => s.onchange = async () => {
    await updateDoc(doc(db, "inquiries", s.dataset.status), { status: s.value, updatedAt: serverTimestamp() });
    await loadInquiries();
  });
  $("#inquiryList").querySelectorAll("[data-remove-inquiry]").forEach(b => b.onclick = async () => {
    if (confirm("Delete this inquiry?")) {
      await deleteDoc(doc(db, "inquiries", b.dataset.removeInquiry));
      await loadInquiries();
    }
  });
}

async function loadEvents() {
  const snap = await getDocs(query(collection(db, "siteEvents"), orderBy("createdAt", "desc"), limit(500)));
  $("#metricVisits").textContent = snap.docs.filter(d => d.data().type === "page_view").length;
}

// Image selection, drag-and-drop, and preview.
const dropZone = $("#imageDropZone");
const imageInput = $("#imageFile");
const imagePreview = $("#imagePreview");
const imagePrompt = $("#imageUploadPrompt");
const imageFileName = $("#imageFileName");
const imageUrlInput = $("#carForm").elements.image;

function clearObjectPreview() {
  if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
  previewObjectUrl = null;
}
function showCurrentImage(url) {
  clearObjectPreview();
  selectedImageFile = null;
  imageInput.value = "";
  imageFileName.textContent = "";
  if (url) {
    imagePreview.src = url;
    imagePreview.classList.remove("hidden");
    imagePrompt.classList.add("hidden");
  } else {
    imagePreview.removeAttribute("src");
    imagePreview.classList.add("hidden");
    imagePrompt.classList.remove("hidden");
  }
}
function chooseImage(file) {
  if (!file) return;
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    alert("Please choose a JPG, PNG, WEBP, or GIF image.");
    imageInput.value = "";
    return;
  }
  if (file.size > MAX_IMAGE_SIZE) {
    alert("Image is too large. Please choose an image no larger than 8 MB.");
    imageInput.value = "";
    return;
  }
  clearObjectPreview();
  selectedImageFile = file;
  previewObjectUrl = URL.createObjectURL(file);
  imagePreview.src = previewObjectUrl;
  imagePreview.classList.remove("hidden");
  imagePrompt.classList.add("hidden");
  imageFileName.textContent = file.name;
}
dropZone.addEventListener("click", e => {
  if (e.target !== imageInput) imageInput.click();
});
dropZone.addEventListener("keydown", e => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); imageInput.click(); }
});
imageInput.addEventListener("click", e => e.stopPropagation());
imageInput.addEventListener("change", () => chooseImage(imageInput.files[0]));
["dragenter", "dragover"].forEach(type => dropZone.addEventListener(type, e => {
  e.preventDefault(); e.stopPropagation(); dropZone.classList.add("drag-over");
}));
["dragleave", "drop"].forEach(type => dropZone.addEventListener(type, e => {
  e.preventDefault(); e.stopPropagation(); dropZone.classList.remove("drag-over");
}));
dropZone.addEventListener("drop", e => chooseImage(e.dataTransfer.files[0]));

async function uploadImageToCloudinary(file) {
  const { cloudName, uploadPreset } = cloudinaryConfig;
  if (!cloudName || cloudName === "YOUR_CLOUD_NAME" || !uploadPreset || uploadPreset === "YOUR_UNSIGNED_UPLOAD_PRESET") {
    throw new Error("Set your Cloudinary Cloud Name and unsigned Upload Preset in cloudinary-config.js first.");
  }
  const body = new FormData();
  body.append("file", file);
  body.append("upload_preset", uploadPreset);
  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;
  const response = await fetch(endpoint, { method: "POST", body });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.message || "Cloudinary upload failed. Check your Cloud Name and Upload Preset.");
  if (!result.secure_url) throw new Error("Cloudinary did not return an image URL.");
  return result.secure_url;
}

// Inventory editor. When editing, retain the saved image unless a replacement is selected.
function openEditor(car) {
  const f = $("#carForm");
  f.reset();
  f.elements.id.value = car?.id || "";
  $("#editorTitle").innerHTML = car ? "EDIT <em>BUILD.</em>" : "ADD <em>BUILD.</em>";
  if (car) {
    for (const key of ["name", "year", "category", "style", "price", "power", "drive", "transmission", "description"]) {
      f.elements[key].value = car[key] ?? "";
    }
    imageUrlInput.value = car.image || "";
    f.elements.active.checked = car.active !== false;
    f.elements.featured.checked = !!car.featured;
  } else {
    imageUrlInput.value = "";
    f.elements.active.checked = true;
  }
  showCurrentImage(imageUrlInput.value);
  $("#carSaveMessage").textContent = "";
  $("#carEditor").showModal();
}
$("#addCarBtn").addEventListener("click", () => openEditor(null));
$("#editorClose").onclick = () => $("#carEditor").close();
$("#cancelEditor").onclick = () => $("#carEditor").close();

$("#carForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.currentTarget;
const b = f.querySelector('.editor-actions .btn-primary');
  b.disabled = true;
  $("#carSaveMessage").textContent = "Saving build…";
  try {
    const data = Object.fromEntries(new FormData(f).entries());
    let imageUrl = imageUrlInput.value.trim();
    if (selectedImageFile) {
      $("#carSaveMessage").textContent = "Uploading image…";
      imageUrl = await uploadImageToCloudinary(selectedImageFile);
    }
    const payload = {
      name: data.name.trim(), year: data.year.trim(), category: data.category,
      style: data.style.trim(), price: Number(data.price), power: data.power.trim(),
      drive: data.drive.trim(), transmission: data.transmission.trim(),
      image: imageUrl, description: data.description.trim(),
      active: f.elements.active.checked, featured: f.elements.featured.checked,
      updatedAt: serverTimestamp()
    };
    if (data.id) await updateDoc(doc(db, "cars", data.id), payload);
    else await addDoc(collection(db, "cars"), { ...payload, createdAt: serverTimestamp() });
    $("#carEditor").close();
    await loadInventory();
  } catch (err) {
    console.error(err);
    showError($("#carSaveMessage"), friendlyError(err));
  } finally {
    b.disabled = false;
  }
});
