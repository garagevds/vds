
import { auth, db } from "./firebase.js";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  collection,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  deleteField
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

import { currencySymbol } from "./firebase-config.js";
import { cloudinaryConfig } from "./cloudinary-config.js";

const $ = s => document.querySelector(s);
function hidePageLoader() { const loader = $("#pageLoader"); if (loader) { loader.classList.add("is-hidden"); loader.setAttribute("aria-hidden", "true"); } }
const money = n =>
  `${currencySymbol}${Number(n || 0).toLocaleString("en-PH")}`;

const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif"
];

let currentUser = null;
let currentAdmin = null;
let isSuperAdmin = false;
let cars = [];
let inquiries = [];

const imageAngles = {
  front: { field: "imageFront", file: null, objectUrl: null },
  side: { field: "imageSide", file: null, objectUrl: null },
  rear: { field: "imageRear", file: null, objectUrl: null }
};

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
    "auth/unauthorized-domain":
      "Add this website domain in Firebase Authentication → Settings → Authorized domains.",
    "auth/network-request-failed": "Network error. Check your connection.",
    "permission-denied":
      "Firebase denied this action. Check the published Firestore rules and this account's ownership."
  };

  return map[e.code] || e.message || "Something went wrong.";
}

// Record admin actions for the superadmin oversight screens.
async function writeAuditLog(action, details = {}) {
  if (!currentUser || !currentAdmin) return;
  try {
    await addDoc(collection(db, "auditLogs"), {
      actorUid: currentUser.uid,
      actorEmail: currentUser.email || "",
      actorRole: currentAdmin.role || "admin",
      action,
      details,
      createdAt: serverTimestamp()
    });
  } catch (error) {
    // Audit logging must not block the underlying admin action.
    console.warn("Audit entry could not be saved:", error);
  }
}

function dateLabel(value) {
  return value?.toDate
    ? value.toDate().toLocaleString()
    : "Date pending";
}

function scopedCarsQuery() {
  return isSuperAdmin
    ? collection(db, "cars")
    : query(
        collection(db, "cars"),
        where("ownerUid", "==", currentUser.uid)
      );
}

function scopedRequestsQuery() {
  return isSuperAdmin
    ? query(
        collection(db, "purchaseRequests"),
        orderBy("createdAt", "desc"),
        limit(100)
      )
    : query(
        collection(db, "purchaseRequests"),
        where("sellerUid", "==", currentUser.uid),
        orderBy("createdAt", "desc"),
        limit(100)
      );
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

// AUTHENTICATION AND ADMIN ACCESS
async function initializeAdminAuth() {
  try { await setPersistence(auth, browserLocalPersistence); }
  catch (error) { console.warn("Could not set browser-local auth persistence; using Firebase default:", error); }

  onAuthStateChanged(auth, async user => {
  currentUser = user;
  currentAdmin = null;
  isSuperAdmin = false;

  if (!user) {
    $("#loginPanel").classList.remove("hidden");
    $("#adminAccessError").classList.add("hidden");
    $("#dashboard").classList.add("hidden");
    $("#logoutBtn").classList.add("hidden");
    hidePageLoader();
    return;
  }

  $("#loginPanel").classList.add("hidden");
  $("#adminAccessError").classList.add("hidden");
  $("#dashboard").classList.add("hidden");
  $("#logoutBtn").classList.remove("hidden");

  $("#signedInAs").textContent =
    `Signed in as ${user.email || user.uid}`;

  showError($("#loginMessage"), "Checking administrator access…");

  try {
    const adminSnap = await getDoc(
      doc(db, "admins", user.uid)
    );

    if (
      !adminSnap.exists() ||
      adminSnap.data().active !== true
    ) {
      showError(
        $("#loginMessage"),
        "This account is not an active administrator. Ask the main administrator to authorize your Firebase Authentication UID."
      );

      await signOut(auth);
      return;
    }

    currentAdmin = adminSnap.data();
    isSuperAdmin = currentAdmin.role === "superadmin";

    await writeAuditLog("admin_login", {
      role: currentAdmin.role || "admin"
    });

    $("#dashboard").classList.remove("hidden");

    $("#scopeNotice").textContent = isSuperAdmin
      ? "MAIN ADMINISTRATOR · You can view and manage all accounts' listings and seller requests."
      : "ADMIN DASHBOARD · Your listings and buyer requests remain private. You can also view the shared community inquiry inbox.";

    $("#globalMetrics").classList.toggle(
      "hidden",
      !isSuperAdmin
    );

    $("#metricGrid").classList.toggle(
      "superadmin-layout",
      isSuperAdmin
    );

    $("#globalInquirySection").classList.remove("hidden");

    $("#builderManagementSection")?.classList.toggle(
      "hidden",
      !isSuperAdmin
    );
    $("#superAdminHistory")?.classList.toggle("hidden", !isSuperAdmin);

    showError($("#loginMessage"), "");

    await refreshAll();

  } catch (err) {
    console.error(
      "Admin access verification failed:",
      err
    );

    showError(
      $("#loginMessage"),
      `Could not verify administrator access (${err.code || "unknown error"}): ${friendlyError(err)}`
    );

    $("#dashboard").classList.add("hidden");
    $("#adminAccessError").textContent = `Your session is still active, but dashboard access could not be checked: ${friendlyError(err)}. Refresh to retry or use Sign Out if needed.`;
    $("#adminAccessError").classList.remove("hidden");
  } finally {
    hidePageLoader();
  }
  });
}
initializeAdminAuth();

$("#logoutBtn").addEventListener("click", () => signOut(auth));
$("#refreshBtn").addEventListener("click", refreshAll);
$("#refreshHistoryBtn")?.addEventListener("click", loadSuperAdminHistory);

// REFRESH DASHBOARD
async function refreshAll() {
  try {
    await Promise.all([
      loadInventory(),
      loadPurchaseRequests(),
      loadInquiries()
    ]);

    if (isSuperAdmin) {
      await Promise.all([
        loadEvents(),
        loadBuilderDirectory(),
        loadSuperAdminHistory()
      ]);
    }

  } catch (e) {
    console.error("Admin dashboard data load failed:", e);

    showError(
      $("#loginMessage"),
      `Dashboard could not load (${e.code || "unknown error"}): ${friendlyError(e)}. If a filtered query fails, publish the included firestore.rules and create the suggested Firestore index if Firebase prompts you.`
    );
  }
}

// LOAD VEHICLE INVENTORY
async function loadInventory() {
  const snap = await getDocs(scopedCarsQuery());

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
            ${esc((c.listingStatus || (c.active === false ? "hidden" : "available")).toUpperCase())}
          </span>
        </td>

        <td>
          <div class="row-actions">
            <button data-edit="${esc(c.id)}">EDIT</button>

            <button data-toggle="${esc(c.id)}" ${(c.listingStatus === "pending" || c.listingStatus === "sold") ? "disabled title=\"Resolve the purchase request first\"" : ""}>
              ${c.active === false ? "PUBLISH" : "HIDE"}
            </button>

            <button class="danger" data-delete="${esc(c.id)}">
              DELETE
            </button>
          </div>
        </td>
      </tr>
    `).join("")
    : `
      <tr>
        <td colspan="5">
          No builds assigned to this account yet.
          Select ADD BUILD to create your first listing.
        </td>
      </tr>
    `;

  $("#inventoryRows")
    .querySelectorAll("[data-edit]")
    .forEach(b => {
      b.onclick = () =>
        openEditor(cars.find(c => c.id === b.dataset.edit));
    });

  $("#inventoryRows")
    .querySelectorAll("[data-toggle]")
    .forEach(b => {
      b.onclick = async () => {
        try {
          const c = cars.find(
            x => x.id === b.dataset.toggle
          );

          if (c.listingStatus === "pending" || c.listingStatus === "sold") {
            throw new Error("Resolve the pending request first. Sold vehicles cannot be republished.");
          }
          const republishingExpired = c.active === false && c.listingStatus === "expired";
          await updateDoc(doc(db, "cars", c.id), {
            active: c.active === false,
            listingStatus: "available",
            ...(republishingExpired ? { createdAt: serverTimestamp(), expiredAt: deleteField() } : {}),
            updatedAt: serverTimestamp()
          });

          await loadInventory();

        } catch (e) {
          alert(friendlyError(e));
        }
      };
    });

  $("#inventoryRows")
    .querySelectorAll("[data-delete]")
    .forEach(b => {
      b.onclick = async () => {
        try {
          const c = cars.find(
            x => x.id === b.dataset.delete
          );

          if (confirm(`Permanently delete ${c.name}?`)) {
            await deleteDoc(doc(db, "cars", c.id));
            await loadInventory();
          }

        } catch (e) {
          alert(friendlyError(e));
        }
      };
    });
}

// LOAD GENERAL INQUIRIES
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
          •
          ${esc(
            i.contactType === "builder"
              ? "BUILDER CONTACT / BUILD SUBMISSION"
              : i.contactType === "admin"
                ? "ADMIN CONTACT"
                : (i.interest || "General")
          )}
        </small>

        <p>${esc(i.message)}</p>

        <p>
          <a href="mailto:${encodeURIComponent(i.email || "")}">
            ${esc(i.email)}
          </a>
          • Source: ${esc(i.source || "website")}
        </p>

        ${i.contactType === "builder"
          ? `<p><b>Assigned builder:</b> ${esc(i.assignedBuilderName || "Not recorded")}</p>`
          : ""}

        ${Array.isArray(i.images) && i.images.length
          ? `
            <div class="inquiry-photo-grid">
              ${i.images.slice(0, 3).map((url, index) => `
                <a
                  href="${esc(url)}"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <img
                    src="${esc(url)}"
                    alt="Builder submission photo ${index + 1}"
                    loading="lazy"
                  >
                </a>
              `).join("")}
            </div>
          `
          : ""}

        ${isSuperAdmin
          ? `
            <div class="inquiry-actions">

              <select
                class="status-select"
                data-status="${esc(i.id)}"
              >
                <option value="new" ${i.status === "new" ? "selected" : ""}>NEW</option>
                <option value="contacted" ${i.status === "contacted" ? "selected" : ""}>CONTACTED</option>
                <option value="closed" ${i.status === "closed" ? "selected" : ""}>CLOSED</option>
              </select>

              <button
                class="small-button"
                data-remove-inquiry="${esc(i.id)}"
              >
                DELETE
              </button>

            </div>
          `
          : `
            <p class="muted tiny">
              View only · Contact the main administrator for status changes.
            </p>
          `
        }

      </article>
    `).join("")
    : `<p class="muted">No inquiries received yet.</p>`;

  $("#inquiryList")
    .querySelectorAll("[data-status]")
    .forEach(s => {
      s.onchange = async () => {
        try {
          await updateDoc(
            doc(db, "inquiries", s.dataset.status),
            {
              status: s.value,
              updatedAt: serverTimestamp()
            }
          );

          await loadInquiries();

        } catch (e) {
          alert(friendlyError(e));
        }
      };
    });

  $("#inquiryList")
    .querySelectorAll("[data-remove-inquiry]")
    .forEach(b => {
      b.onclick = async () => {
        if (!confirm("Delete this inquiry?")) return;

        try {
          await deleteDoc(
            doc(db, "inquiries", b.dataset.removeInquiry)
          );

          await loadInquiries();

        } catch (e) {
          alert(friendlyError(e));
        }
      };
    });
}

// LOAD BUYER PURCHASE REQUESTS
async function loadPurchaseRequests() {
  const snap = await getDocs(scopedRequestsQuery());

  const requests = snap.docs.map(d => ({
    id: d.id,
    ...d.data()
  }));

  const host = $("#purchaseRequestList");

  host.innerHTML = requests.length
    ? requests.map(r => `
      <article class="inquiry-item">

        <h3>
          ${esc(r.vehicleName)}
          <span class="status-pill">
            ${esc((r.status || "pending").toUpperCase())}
          </span>
        </h3>

        <small>
          ${r.createdAt?.toDate
            ? r.createdAt.toDate().toLocaleString()
            : "Date pending"}
          · ${money(r.displayValue)} display value
        </small>

        <p>
          <b>Buyer:</b>
          ${esc(r.buyerName)}
          ·
          <a href="mailto:${encodeURIComponent(r.buyerEmail || "")}">
            ${esc(r.buyerEmail)}
          </a>
          ${r.buyerPhone ? `· ${esc(r.buyerPhone)}` : ""}
        </p>

        <p>
          <b>Seller:</b>
          ${esc(r.sellerName)}
          ·
          <a href="mailto:${encodeURIComponent(r.sellerEmail || "")}">
            ${esc(r.sellerEmail)}
          </a>
          ${r.sellerPhone ? `· ${esc(r.sellerPhone)}` : ""}
        </p>

        ${r.buyerMessage
          ? `<p>${esc(r.buyerMessage)}</p>`
          : ""}

        <div class="inquiry-actions">

          <select
            class="status-select"
            data-request-status="${esc(r.id)}"
          >
            <option value="pending" ${r.status === "pending" ? "selected" : ""}>PENDING</option>
            <option value="contacted" ${r.status === "contacted" ? "selected" : ""}>CONTACTED</option>
            <option value="completed" ${r.status === "completed" ? "selected" : ""}>COMPLETED</option>
            <option value="cancelled" ${r.status === "cancelled" ? "selected" : ""}>CANCELLED</option>
          </select>

        </div>

      </article>
    `).join("")
    : `<p class="muted">No buyer requests for your listings yet.</p>`;

  host.querySelectorAll("[data-request-status]")
    .forEach(select => {
      select.addEventListener("change", async () => {
        try {
          await updateDoc(
            doc(db, "purchaseRequests", select.dataset.requestStatus),
            {
              status: select.value,
              updatedAt: serverTimestamp()
            }
          );

          const changedRequest = requests.find(r => r.id === select.dataset.requestStatus);
          await writeAuditLog("purchase_request_status_changed", {
            vehicleName: changedRequest?.vehicleName || "",
            status: select.value,
            requestId: select.dataset.requestStatus
          });
          await loadPurchaseRequests();

        } catch (e) {
          alert(friendlyError(e));
        }
      });
    });
}

// SITE EVENTS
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

// BUILDER DIRECTORY
async function loadBuilderDirectory() {
  const host = $("#builderDirectory");
  if (!host) return;

  const snap = await getDocs(
    collection(db, "builders")
  );

  const builders = snap.docs
    .map(d => ({
      uid: d.id,
      ...d.data()
    }))
    .sort((a, b) =>
      String(a.displayName || "").localeCompare(
        String(b.displayName || "")
      )
    );

  host.innerHTML = builders.length
    ? builders.map(b => `
      <article class="inquiry-item">

        <h3>
          ${esc(b.displayName || "Unnamed builder")}
          <span class="status-pill">
            ${b.active === true
              ? (b.available === true ? "AVAILABLE" : "UNAVAILABLE")
              : "INACTIVE"}
          </span>
        </h3>

        <p>
          ${esc(b.email || "No email recorded")}
          · ${esc(b.uid)}
        </p>

        <div class="inquiry-actions">
          <button
            class="small-button"
            data-builder-active="${esc(b.uid)}"
            data-next-active="${b.active === true ? "false" : "true"}"
          >
            ${b.active === true ? "DEACTIVATE" : "ACTIVATE"}
          </button>
        </div>

      </article>
    `).join("")
    : '<p class="muted">No builder accounts have been registered yet.</p>';

  host.querySelectorAll("[data-builder-active]")
    .forEach(button => {
      button.addEventListener("click", async () => {
        const uid = button.dataset.builderActive;
        const nextActive =
          button.dataset.nextActive === "true";

        if (!confirm(
          `${nextActive ? "Activate" : "Deactivate"} this builder account?`
        )) return;

        try {
          await updateDoc(
            doc(db, "builders", uid),
            {
              active: nextActive,
              ...(nextActive
                ? {}
                : {
                    available: false,
                    visibility: "private"
                  }),
              updatedAt: serverTimestamp()
            }
          );

          await writeAuditLog(nextActive ? "builder_activated" : "builder_deactivated", {
            builderUid: uid,
            builderName: button.closest(".inquiry-item")?.querySelector("h3")?.textContent?.trim() || uid
          });
          await loadBuilderDirectory();

        } catch (error) {
          alert(friendlyError(error));
        }
      });
    });
}

// SUPERADMIN HISTORY: logins, request outcomes, listings and audit activity.
async function loadSuperAdminHistory() {
  if (!isSuperAdmin) return;

  const [auditSnap, requestSnap, carSnap] = await Promise.all([
    getDocs(query(collection(db, "auditLogs"), orderBy("createdAt", "desc"), limit(100))),
    getDocs(query(collection(db, "purchaseRequests"), orderBy("createdAt", "desc"), limit(100))),
    getDocs(query(collection(db, "cars"), orderBy("createdAt", "desc"), limit(100)))
  ]);

  const logs = auditSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const requests = requestSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const listings = carSnap.docs.map(d => ({ id: d.id, ...d.data() }));

  const logins = logs.filter(log => log.action === "admin_login");
  $("#loginHistoryList").innerHTML = logins.length
    ? logins.map(log => `
      <article class="history-item">
        <strong>${esc(log.actorEmail || log.actorUid || "Unknown account")}</strong>
        <span class="history-status">${esc((log.actorRole || "admin").toUpperCase())}</span>
        <small>${dateLabel(log.createdAt)}</small>
      </article>`).join("")
    : '<p class="muted">No admin logins have been recorded yet.</p>';

  $("#transactionHistoryList").innerHTML = requests.length
    ? requests.map(r => `
      <article class="history-item">
        <strong>${esc(r.vehicleName || "Vehicle request")}</strong>
        <span class="history-status">${esc((r.status || "pending").toUpperCase())}</span>
        <small>${dateLabel(r.createdAt)} · ${money(r.displayValue)} display value</small>
        <p>Buyer: ${esc(r.buyerName || "—")} · Seller: ${esc(r.sellerName || "—")}</p>
        <p>Assigned seller account: ${esc(r.sellerEmail || r.sellerUid || "Not recorded")}</p>
        <small>${r.status === "completed" ? "Marked completed by seller/admin; exchange/payment not independently verified." : "Buyer request; no payment processed by VDS."}</small>
      </article>`).join("")
    : '<p class="muted">No buyer requests recorded yet.</p>';

  $("#listingHistoryList").innerHTML = listings.length
    ? listings.map(car => `
      <article class="history-item">
        <strong>${esc(car.name || "Untitled build")}</strong>
        <span class="history-status">${car.active === false ? "HIDDEN" : "PUBLISHED"}</span>
        <small>Posted: ${dateLabel(car.createdAt)} · Last updated: ${dateLabel(car.updatedAt)}</small>
        <p>Assigned account: ${esc(car.ownerEmail || car.sellerEmail || car.ownerUid || "Account UID not recorded")}</p>
        <p>${esc(car.category || "—")} · ${money(car.price)}</p>
      </article>`).join("")
    : '<p class="muted">No vehicle listings found.</p>';

  $("#adminActivityList").innerHTML = logs.length
    ? logs.map(log => `
      <article class="history-item">
        <strong>${esc(String(log.action || "activity").replaceAll("_", " ").toUpperCase())}</strong>
        <small>${dateLabel(log.createdAt)} · ${esc(log.actorEmail || log.actorUid || "Unknown account")} (${esc(log.actorRole || "admin")})</small>
        <p>${esc(log.details?.label || log.details?.vehicleName || log.details?.builderName || log.details?.status || "")}</p>
      </article>`).join("")
    : '<p class="muted">No activity has been recorded yet.</p>';
}

// IMAGE PREVIEW MANAGEMENT
function clearAnglePreview(angle) {
  const state = imageAngles[angle];

  if (state.objectUrl) {
    URL.revokeObjectURL(state.objectUrl);
  }

  state.objectUrl = null;
  state.file = null;
}

function setAnglePreview(angle, url, fileName = "") {
  const preview = $(`#${angle}ImagePreview`);
  const prompt = $(`#${angle}UploadPrompt`);
  const name = $(`#${angle}ImageFileName`);

  if (url) {
    preview.src = url;
    preview.classList.remove("hidden");
    prompt.classList.add("hidden");
  } else {
    preview.removeAttribute("src");
    preview.classList.add("hidden");
    prompt.classList.remove("hidden");
  }

  name.textContent = fileName;
}

function chooseAngleImage(angle, file) {
  if (!file) return;

  const inputId =
    `#image${angle[0].toUpperCase() + angle.slice(1)}File`;

  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    alert("Please choose a JPG, PNG, WEBP, or GIF image.");
    $(inputId).value = "";
    return;
  }

  if (file.size > MAX_IMAGE_SIZE) {
    alert("Each image must be no larger than 8 MB.");
    $(inputId).value = "";
    return;
  }

  clearAnglePreview(angle);

  const state = imageAngles[angle];

  state.file = file;
  state.objectUrl = URL.createObjectURL(file);

  setAnglePreview(
    angle,
    state.objectUrl,
    file.name
  );
}

// IMAGE DROP ZONES
for (const angle of Object.keys(imageAngles)) {
  const cap =
    angle[0].toUpperCase() + angle.slice(1);

  const zone = $(`#${angle}DropZone`);
  const input = $(`#image${cap}File`);

  zone.addEventListener("click", e => {
    if (e.target !== input) input.click();
  });

  zone.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      input.click();
    }
  });

  input.addEventListener("click", e =>
    e.stopPropagation()
  );

  input.addEventListener("change", () =>
    chooseAngleImage(angle, input.files[0])
  );

  ["dragenter", "dragover"].forEach(type => {
    zone.addEventListener(type, e => {
      e.preventDefault();
      e.stopPropagation();
      zone.classList.add("drag-over");
    });
  });

  ["dragleave", "drop"].forEach(type => {
    zone.addEventListener(type, e => {
      e.preventDefault();
      e.stopPropagation();
      zone.classList.remove("drag-over");
    });
  });

  zone.addEventListener("drop", e => {
    chooseAngleImage(
      angle,
      e.dataTransfer.files[0]
    );
  });
}

function resetAngleUploads(car = null) {
  for (const angle of Object.keys(imageAngles)) {
    clearAnglePreview(angle);

    const cap =
      angle[0].toUpperCase() + angle.slice(1);

    $(`#image${cap}File`).value = "";

    const saved =
      car?.[imageAngles[angle].field] ||
      (angle === "front" ? car?.image : "") ||
      car?.image ||
      "";

    setAnglePreview(angle, saved);
  }
}

// CLOUDINARY IMAGE UPLOAD
async function uploadImageToCloudinary(file) {
  const { cloudName, uploadPreset } = cloudinaryConfig;

  // These are the configured Cloudinary values for this project.
  // Only reject missing settings; do not reject valid configured values.
  if (!cloudName?.trim() || !uploadPreset?.trim()) {
    throw new Error(
      "Set your Cloudinary Cloud Name and unsigned Upload Preset in cloudinary-config.js first."
    );
  }

  const body = new FormData();

  body.append("file", file);
  body.append("upload_preset", uploadPreset);

  const endpoint =
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;

  const response = await fetch(endpoint, {
    method: "POST",
    body
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result.error?.message || "Cloudinary upload failed."
    );
  }

  if (!result.secure_url || !result.public_id) {
    throw new Error(
      "Cloudinary did not return the image URL and public ID."
    );
  }

  return { url: result.secure_url, publicId: result.public_id };
}

// UPDATED VEHICLE EDITOR
// This avoids accessing sellerEmail and sellerPhone,
// which are not present in the supplied admin.html.
function openEditor(car) {
  const f = $("#carForm");

  f.reset();

  f.elements.id.value = car?.id || "";

  $("#editorTitle").innerHTML = car
    ? "EDIT <em>BUILD.</em>"
    : "ADD <em>BUILD.</em>";

  if (car) {
    const fields = [
      "name",
      "year",
      "category",
      "style",
      "price",
      "power",
      "drive",
      "transmission",
      "description",
      "sellerName",
      "sellerMessenger",
      "sellerDiscord"
    ];

    for (const key of fields) {
      const field = f.elements.namedItem(key);

      if (field) {
        field.value = car[key] ?? "";
      }
    }

    if (f.elements.namedItem("active")) {
      f.elements.active.checked =
        car.active !== false;
    }

    if (f.elements.namedItem("featured")) {
      f.elements.featured.checked =
        !!car.featured;
    }

  } else {
    if (f.elements.namedItem("active")) {
      f.elements.active.checked = true;
    }

    if (f.elements.namedItem("featured")) {
      f.elements.featured.checked = false;
    }
  }

  resetAngleUploads(car);

  $("#carSaveMessage").textContent = "";

  $("#carEditor").showModal();
}

// EDITOR BUTTONS
$("#addCarBtn").addEventListener("click", () =>
  openEditor(null)
);

$("#editorClose").onclick = () =>
  $("#carEditor").close();

$("#cancelEditor").onclick = () =>
  $("#carEditor").close();

// SAVE VEHICLE
$("#carForm").addEventListener("submit", async e => {
  e.preventDefault();

  const f = e.currentTarget;
  const b = f.querySelector(
    ".editor-actions .btn-primary"
  );

  b.disabled = true;

  $("#carSaveMessage").textContent =
    "Saving build…";

  try {
    const data = Object.fromEntries(
      new FormData(f).entries()
    );

    if (
      !data.id &&
      Object.values(imageAngles).some(
        state => !state.file
      )
    ) {
      throw new Error(
        "Please upload all three photos (front, side, and rear) for a new vehicle listing."
      );
    }

    const uploadedImages = {};
    const uploadedImagePublicIds = {};

    for (const angle of Object.keys(imageAngles)) {
      const state = imageAngles[angle];

      const existing = cars.find(
        car => car.id === data.id
      );

      const oldUrl =
        existing?.[state.field] ||
        (angle === "front" ? existing?.image : "") ||
        existing?.image ||
        "";

      if (state.file) {
        $("#carSaveMessage").textContent =
          `Uploading ${angle} photo…`;

        const uploaded = await uploadImageToCloudinary(state.file);
        uploadedImages[state.field] = uploaded.url;
        uploadedImagePublicIds[state.field] = uploaded.publicId;
      } else {
        uploadedImages[state.field] = oldUrl;
        const oldPublicIds = existing?.imagePublicIds || {};
        if (oldPublicIds[state.field]) uploadedImagePublicIds[state.field] = oldPublicIds[state.field];
      }
    }

    const oldCar = cars.find(
      car => car.id === data.id
    );

    const payload = {
      name: data.name.trim(),
      year: (data.year || "").trim(),
      category: data.category,
      style: data.style.trim(),

      price: Number(data.price),

      power: (data.power || "").trim(),
      drive: (data.drive || "").trim(),
      transmission: (data.transmission || "").trim(),

      image: uploadedImages.imageFront,
      ...uploadedImages,
      imagePublicIds: uploadedImagePublicIds,

      sellerName: (data.sellerName || "").trim(),
      sellerEmail: (data.sellerEmail || "").trim(),
      sellerPhone: (data.sellerPhone || "").trim(),

      sellerMessenger:
        (data.sellerMessenger || "").trim(),

      sellerDiscord:
        (data.sellerDiscord || "").trim(),

      description: data.description.trim(),

      ownerUid: oldCar?.ownerUid || currentUser.uid,
      ownerEmail: oldCar
        ? (oldCar.ownerEmail || oldCar.sellerEmail || "")
        : (currentUser.email || ""),

      active: f.elements.active.checked,
      featured: f.elements.featured.checked,

      updatedAt: serverTimestamp()
    };

    if (data.id) {
      await updateDoc(
        doc(db, "cars", data.id),
        payload
      );
    } else {
      await addDoc(
        collection(db, "cars"),
        {
          ...payload,
          listingStatus: "available",
          createdAt: serverTimestamp()
        }
      );
    }

    await writeAuditLog(data.id ? "vehicle_updated" : "vehicle_posted", {
      vehicleName: payload.name,
      label: `${data.id ? "Updated" : "Posted"} ${payload.name}`
    });

    $("#carEditor").close();

    resetAngleUploads(null);

    await loadInventory();

  } catch (err) {
    console.error(err);

    showError(
      $("#carSaveMessage"),
      friendlyError(err)
    );

  } finally {
    b.disabled = false;
  }
});
