import { auth, db } from "./firebase.js";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { collection, doc, getDoc, getDocs, query, where, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const $ = s => document.querySelector(s);
function hidePageLoader() {
  const loader = $("#pageLoader");
  if (loader) {
    loader.classList.add("is-hidden");
    loader.setAttribute("aria-hidden", "true");
  }
}
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let user = null, builder = null;
function validSocialUrl(value, hosts) {
  if (!value) return "";
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || !hosts.some(host => url.hostname === host || url.hostname.endsWith("." + host))) return null;
    return url.href;
  } catch { return null; }
}
function errorText(e) { return e.code === "permission-denied" ? "Permission denied. Ask the superadmin to check your builders document and Firestore rules." : (e.message || "Something went wrong."); }

$("#builderLoginForm").addEventListener("submit", async e => {
  e.preventDefault(); const form = e.currentTarget, button = form.querySelector("button"); button.disabled = true;
  $("#builderLoginMessage").textContent = "Signing in…";
  try { await signInWithEmailAndPassword(auth, form.email.value.trim(), form.password.value); }
  catch (err) { $("#builderLoginMessage").textContent = errorText(err); }
  finally { button.disabled = false; }
});

async function initializeBuilderAuth() {
  try { await setPersistence(auth, browserLocalPersistence); }
  catch (error) { console.warn("Could not set browser-local auth persistence; using Firebase default:", error); }
  onAuthStateChanged(auth, async signedUser => {
  user = signedUser; builder = null;
  if (!signedUser) { $("#builderLoginPanel").classList.remove("hidden"); $("#builderDashboard").classList.add("hidden"); $("#builderAccessError").classList.add("hidden"); $("#builderLogout").classList.add("hidden"); hidePageLoader(); return; }
  $("#builderLoginPanel").classList.add("hidden"); $("#builderDashboard").classList.add("hidden"); $("#builderLogout").classList.remove("hidden");
  try {
    const snap = await getDoc(doc(db, "builders", signedUser.uid));
    if (!snap.exists() || snap.data().active !== true || snap.data().role !== "builder") {
      $("#builderLoginMessage").textContent = "This account is not an active builder. Ask the superadmin to register your Firebase UID in Firestore → builders.";
      await signOut(auth); return;
    }
    builder = snap.data();
    $("#builderTiktokUrl").value = builder.tiktokUrl || "";
    $("#builderDiscordUrl").value = builder.discordUrl || "";
    $("#builderSignedIn").textContent = `Signed in as ${builder.displayName || signedUser.email || signedUser.uid}`;
    $("#builderDashboard").classList.remove("hidden");
    renderAvailability(); await loadBuilderInquiries();
  } catch (err) {
    console.error(err);
    $("#builderAccessError").textContent = `Your session is still active, but the builder dashboard could not load: ${errorText(err)}. Refresh to retry or sign out if needed.`;
    $("#builderAccessError").classList.remove("hidden");
  } finally { hidePageLoader(); }
  });
}
initializeBuilderAuth();

function renderAvailability() {
  const available = builder?.available === true;
  $("#availabilityLabel").textContent = available ? "AVAILABLE · VISIBLE ON WEBSITE" : "UNAVAILABLE · HIDDEN FROM WEBSITE";
  $("#availabilityToggle").textContent = available ? "SET UNAVAILABLE" : "SET AVAILABLE";
  $("#builderMetricAvailability").textContent = available ? "ON" : "OFF";
}

$("#availabilityToggle").addEventListener("click", async () => {
  const next = !(builder.available === true), button = $("#availabilityToggle"); button.disabled = true;
  try {
    await updateDoc(doc(db, "builders", user.uid), { available: next, visibility: next ? "public" : "private", updatedAt: serverTimestamp() });
    builder.available = next; builder.visibility = next ? "public" : "private"; renderAvailability();
  } catch (err) { alert(errorText(err)); }
  finally { button.disabled = false; }
});

$("#builderSocialForm").addEventListener("submit", async e => {
  e.preventDefault();
  const form = e.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const message = $("#builderSocialMessage");
  const tiktokInput = form.tiktokUrl.value.trim();
  const discordInput = form.discordUrl.value.trim();
  const tiktokUrl = validSocialUrl(tiktokInput, ["tiktok.com"]);
  const discordUrl = validSocialUrl(discordInput, ["discord.com"]);
  if (tiktokUrl === null) { message.textContent = "Enter a valid HTTPS TikTok profile URL."; return; }
  if (discordUrl === null) { message.textContent = "Enter a valid HTTPS Discord profile URL (for example, https://discord.com/users/your-user-id)."; return; }
  button.disabled = true;
  message.textContent = "Saving your social links…";
  try {
    await updateDoc(doc(db, "builders", user.uid), {
      tiktokUrl, discordUrl, updatedAt: serverTimestamp()
    });
    builder.tiktokUrl = tiktokUrl;
    builder.discordUrl = discordUrl;
    message.textContent = "Your social contact links have been saved.";
  } catch (err) {
    message.textContent = errorText(err);
  } finally { button.disabled = false; }
});

$("#builderRefresh").addEventListener("click", loadBuilderInquiries);
async function loadBuilderInquiries() {
  const host = $("#builderInquiryList"); host.textContent = "Loading inquiries…";
  try {
    const snap = await getDocs(query(collection(db, "inquiries"), where("assignedBuilderUid", "==", user.uid)));
    const items = snap.docs.map(d => ({id:d.id,...d.data()})).sort((a,b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
    $("#builderMetricTotal").textContent = items.length;
    $("#builderMetricNew").textContent = items.filter(i => (i.status || "new") === "new").length;
    host.innerHTML = items.length ? items.map(i => `<article class="inquiry-item">
      <h3>${esc(i.name)} <span class="status-pill">${esc((i.status || "new").toUpperCase())}</span></h3>
      <small>${i.createdAt?.toDate ? i.createdAt.toDate().toLocaleString() : "Date pending"} · BUILDER SUBMISSION</small>
      <p><b>Contact:</b> <a href="mailto:${encodeURIComponent(i.email)}">${esc(i.email)}</a></p><p>${esc(i.message)}</p>
      ${Array.isArray(i.images) && i.images.length ? `<div class="inquiry-photo-grid">${i.images.slice(0,3).map((url,n)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer"><img src="${esc(url)}" alt="Build photo ${n+1}" loading="lazy"></a>`).join("")}</div>` : ""}
      <div class="inquiry-actions"><select class="status-select" data-inquiry-status="${i.id}"><option value="new" ${i.status === "new" ? "selected" : ""}>NEW</option><option value="contacted" ${i.status === "contacted" ? "selected" : ""}>CONTACTED</option><option value="closed" ${i.status === "closed" ? "selected" : ""}>CLOSED</option></select></div>
    </article>`).join("") : '<p class="muted">No submissions have been assigned to you yet.</p>';
    host.querySelectorAll("[data-inquiry-status]").forEach(select => select.addEventListener("change", async () => {
      try { await updateDoc(doc(db,"inquiries",select.dataset.inquiryStatus),{status:select.value,updatedAt:serverTimestamp()}); await loadBuilderInquiries(); }
      catch (err) { alert(errorText(err)); }
    }));
  } catch (err) { console.error(err); host.textContent = `Could not load your inquiries: ${errorText(err)}`; }
}

$("#builderLogout").addEventListener("click", () => signOut(auth));
