
import { auth, db, storage } from "./firebase.js";

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  limit,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

import {
  ref,
  uploadBytes,
  getDownloadURL
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";

import { currencySymbol } from "./firebase-config.js";

const $ = s => document.querySelector(s);
const money = n => `${currencySymbol}${Number(n || 0).toLocaleString("en-PH")}`;

let currentUser = null;
let cars = [];
let inquiries = [];
let selectedImageFile = null;
let previewObjectUrl = null;

function esc(v = "") {
  return String(v).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function showError(el, msg) {
  el.textContent = msg;
}

function friendlyError(e) {
  const map = {
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/too-many-requests": "Too many attempts. Try again later.",
    "auth/unauthorized-domain": "Add this website domain in Firebase Authentication → Settings → Authorized domains.",
    "auth/network-request-failed": "Network error. Check your connection.",
    "storage/unauthorized": "Image upload denied. Check your Firebase Storage security rules.",
    "storage/quota-exceeded": "Firebase Storage quota exceeded.",
    "storage/retry-limit-exceeded": "Upload timed out. Please try again."
  };

  return map[e.code] || e.message || "Something went wrong.";
}

// LOGIN
$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault();

  const f = e.currentTarget;
  const b = f.querySelector("button");

  b.disabled = true;
  showError($("#loginMessage"), "Signing in…");

  try {
    await signInWithEmailAndPassword(
      auth,
      f.email.value.trim(),
      f.password.value
    );
  } catch (err) {
    showError($("#loginMessage"), friendlyError(err));
  } finally {
    b.disabled = false;
  }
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

// DASHBOARD
async function refreshAll() {
  try {
    await Promise.all([
      loadInventory(),
      loadInquiries(),
      loadEvents()
    ]);
  } catch (e) {
    console.error(e);
    alert("Could not load dashboard data. Check Firestore rules and Firebase configuration.");
  }
}

// INVENTORY
async function loadInventory() {
  const snap = await getDocs(collection(db, "cars"));

  cars = snap.docs.map(d => ({
    id: d.id,
    ...d.data()
  }));

  $("#metricCars").textContent =
    cars.filter(c => c.active !== false).length;

  $("#inventoryRows").innerHTML = cars.length
    ? cars.map(c => `
      <tr>
        <td>
          <b>${esc(c.name)}</b><br>
          <small>${esc(c.year || "")}</small>
        </td>
        <td>${esc(c.category || "—")}</td>
        <td>${money(c.price)}</td>
        <td>
          <span class="status-pill">
            ${c.active === false ? "HIDDEN" : "LIVE"}
          </span>
        </td>
        <td>
          <div class="row-actions">
            <button data-edit="${c.id}">EDIT</button>
            <button data-toggle="${c.id}">
              ${c.active === false ? "PUBLISH" : "HIDE"}
            </button>
            <button class="danger" data-delete="${c.id}">DELETE</button>
          </div>
        </td>
      </tr>
    `).join("")
    : `<tr><td colspan="5">No builds yet. Select ADD BUILD to create your first listing.</td></tr>`;

  $("#inventoryRows").querySelectorAll("[data-edit]").forEach(b => {
    b.onclick = () => openEditor(cars.find(c => c.id === b.dataset.edit));
  });

  $("#inventoryRows").querySelectorAll("[data-toggle]").forEach(b => {
    b.onclick = async () => {
      const c = cars.find(x => x.id === b.dataset.toggle);

      await updateDoc(doc(db, "cars", c.id), {
        active: c.active === false,
        updatedAt: serverTimestamp()
      });

      await loadInventory();
    };
  });

  $("#inventoryRows").querySelectorAll("[data-delete]").forEach(b => {
    b.onclick = async () => {
      const c = cars.find(x => x.id === b.dataset.delete);

      if (confirm(`Permanently delete ${c.name}?`)) {
        await deleteDoc(doc(db, "cars", c.id));
        await loadInventory();
      }
    };
  });
}

// CUSTOMER INQUIRIES
async function loadInquiries() {
  const snap = await getDocs(
    query(
      collection(db, "inquiries"),
      orderBy("createdAt", "desc"),
      limit(100)
    )
  );

  inquiries = snap.docs.map(d => ({
    id: d.id,
    ...d.data()
  }));

  $("#metricInquiries").textContent = inquiries.length;

  $("#metricNew").textContent =
    inquiries.filter(i => i.status === "new").length;

  $("#inquiryList").innerHTML = inquiries.length
    ? inquiries.map(i => `
      <article class="inquiry-item">
        <h3>
          ${esc(i.name)}
          <span class="status-pill">
            ${esc((i.status || "new").toUpperCase())}
          </span>
        </h3>

        <small>
          ${i.createdAt?.toDate
            ? i.createdAt.toDate().toLocaleString()
            : "Date pending"}
          • ${esc(i.interest || "General")}
        </small>

        <p>${esc(i.message)}</p>

        <p>
          <a href="mailto:${encodeURIComponent(i.email)}">
            ${esc(i.email)}
          </a>
          • Source: ${esc(i.source || "website")}
        </p>

        <div class="inquiry-actions">
          <select class="status-select" data-status="${i.id}">
            <option value="new" ${i.status === "new" ? "selected" : ""}>NEW</option>
            <option value="contacted" ${i.status === "contacted" ? "selected" : ""}>CONTACTED</option>
            <option value="closed" ${i.status === "closed" ? "selected" : ""}>CLOSED</option>
          </select>

          <button class="small-button" data-remove-inquiry="${i.id}">
            DELETE
          </button>
        </div>
      </article>
    `).join("")
    : `<p class="muted">No inquiries received yet.</p>`;

  $("#inquiryList").querySelectorAll("[data-status]").forEach(s => {
    s.onchange = async () => {
      await updateDoc(doc(db, "inquiries", s.dataset.status), {
        status: s.value,
        updatedAt: serverTimestamp()
      });

      await loadInquiries();
    };
  });

  $("#inquiryList").querySelectorAll("[data-remove-inquiry]").forEach(b => {
    b.onclick = async () => {
      if (confirm("Delete this inquiry?")) {
        await deleteDoc(doc(db, "inquiries", b.dataset.removeInquiry));
        await loadInquiries();
      }
    };
  });
}

// WEBSITE EVENTS
async function loadEvents() {
  const snap = await getDocs(
    query(
      collection(db, "siteEvents"),
      orderBy("createdAt", "desc"),
      limit(500)
    )
  );

  $("#metricVisits").textContent =
    snap.docs.filter(d => d.data().type === "page_view").length;
}

// IMAGE UPLOAD
const imageDropZone = $("#imageDropZone");
const imageFileInput = $("#imageFile");
const imagePreview = $("#imagePreview");
const imageFileName = $("#imageFileName");

function clearImagePreview() {
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = null;
  }

  selectedImageFile = null;
  imageFileInput.value = "";
  imagePreview.removeAttribute("src");
  imagePreview.hidden = true;
  $("#imageUploadPrompt").hidden = false;
  imageFileName.textContent = "No image selected";
}

function displayImagePreview(file) {
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Please select a valid image file.");
    return;
  }

  if (file.size > 8 * 1024 * 1024) {
    alert("Image is too large. Maximum file size is 8MB.");
    return;
  }

  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl);
  }

  selectedImageFile = file;
  previewObjectUrl = URL.createObjectURL(file);

  imagePreview.src = previewObjectUrl;
  imagePreview.hidden = false;

  $("#imageUploadPrompt").hidden = true;

  imageFileName.textContent =
    `${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`;
}

// Click to browse
imageDropZone.addEventListener("click", () => {
  imageFileInput.click();
});

// File selection
imageFileInput.addEventListener("change", () => {
  displayImagePreview(imageFileInput.files[0]);
});

// Drag and drop
imageDropZone.addEventListener("dragover", e => {
  e.preventDefault();
  imageDropZone.classList.add("dragover");
});

imageDropZone.addEventListener("dragleave", () => {
  imageDropZone.classList.remove("dragover");
});

imageDropZone.addEventListener("drop", e => {
  e.preventDefault();
  imageDropZone.classList.remove("dragover");

  const file = e.dataTransfer.files[0];

  if (file) {
    displayImagePreview(file);
  }
});

// UPLOAD TO FIREBASE STORAGE
async function uploadVehicleImage(file) {
  if (!currentUser) {
    throw new Error("You must be signed in to upload an image.");
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");

  const filePath =
    `vehicle-images/${currentUser.uid}/${Date.now()}-${safeName}`;

  const storageRef = ref(storage, filePath);

  await uploadBytes(storageRef, file, {
    contentType: file.type
  });

  return await getDownloadURL(storageRef);
}

// INVENTORY EDITOR
function openEditor(car) {
  const f = $("#carForm");

  f.reset();
  clearImagePreview();

  f.elements.id.value = car?.id || "";

  $("#editorTitle").innerHTML = car
    ? 'EDIT <em>BUILD.</em>'
    : 'ADD <em>BUILD.</em>';

  if (car) {
    for (const key of [
      "name",
      "year",
      "category",
      "style",
      "price",
      "power",
      "drive",
      "transmission",
      "description"
    ]) {
      f.elements[key].value = car[key] ?? "";
    }

    f.elements.image.value = car.image || "";

    if (car.image) {
      imagePreview.src = car.image;
      imagePreview.hidden = false;
      $("#imageUploadPrompt").hidden = true;
      imageFileName.textContent = "Current vehicle image";
    }

    f.elements.active.checked = car.active !== false;
    f.elements.featured.checked = !!car.featured;
  } else {
    f.elements.active.checked = true;
  }

  $("#carSaveMessage").textContent = "";
  $("#carEditor").showModal();
}

$("#addCarBtn").addEventListener("click", () => openEditor(null));

$("#editorClose").onclick = () => $("#carEditor").close();
$("#cancelEditor").onclick = () => $("#carEditor").close();

// SAVE BUILD
$("#carForm").addEventListener("submit", async e => {
  e.preventDefault();

  const f = e.currentTarget;
  const b = f.querySelector('button[type="submit"]');

  b.disabled = true;

  const data = Object.fromEntries(new FormData(f).entries());

  try {
    showError($("#carSaveMessage"), "Saving vehicle...");

    let imageUrl = data.image || "";

    // Upload a new image if one was selected
    if (selectedImageFile) {
      showError($("#carSaveMessage"), "Uploading image to Firebase...");

      imageUrl = await uploadVehicleImage(selectedImageFile);
    }

    const payload = {
      name: data.name.trim(),
      year: data.year.trim(),
      category: data.category,
      style: data.style.trim(),
      price: Number(data.price),
      power: data.power.trim(),
      drive: data.drive.trim(),
      transmission: data.transmission.trim(),
      image: imageUrl,
      description: data.description.trim(),
      active: f.elements.active.checked,
      featured: f.elements.featured.checked,
      updatedAt: serverTimestamp()
    };

    showError($("#carSaveMessage"), "Saving vehicle details...");

    if (data.id) {
      await updateDoc(doc(db, "cars", data.id), payload);
    } else {
      await addDoc(collection(db, "cars"), {
        ...payload,
        createdAt: serverTimestamp()
      });
    }

    $("#carEditor").close();
    clearImagePreview();

    await loadInventory();

  } catch (err) {
    console.error(err);
    showError($("#carSaveMessage"), friendlyError(err));
  } finally {
    b.disabled = false;
  }
});
