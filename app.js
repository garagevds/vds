import { db } from "./firebase.js";
import { collection, getDocs, query, where, addDoc, serverTimestamp, doc, updateDoc, increment } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { publicContactEmail, currencySymbol, socialLinks } from "./firebase-config.js";

const $ = s => document.querySelector(s);
const money = n => `${currencySymbol}${Number(n||0).toLocaleString("en-PH")}`;
let vehicles = [];
let analyticsReady = false;

function safeText(v=""){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function placeholderCars(){
 return [
  {id:"sample1",name:"Nissan Silvia S15",year:"2002",category:"DRIFT",style:"Drift Spec",price:1850,power:"482 WHP",drive:"RWD",transmission:"6-Speed",description:"A sharp street-and-drift inspired CPM2 showcase build.",image:"https://images.unsplash.com/photo-1583121274602-3e2820c69888?auto=format&fit=crop&w=1000&q=85",featured:true,active:true},
  {id:"sample2",name:"Toyota Supra",year:"1998",category:"JDM",style:"Street Build",price:2200,power:"550 HP",drive:"RWD",transmission:"6-Speed",description:"A timeless JDM-inspired setup with unmistakable presence.",image:"https://images.unsplash.com/photo-1626668893632-6f3a4466d22f?auto=format&fit=crop&w=1000&q=85",featured:true,active:true},
  {id:"sample3",name:"Porsche 911",year:"2020",category:"SUPERCAR",style:"Track Inspired",price:3400,power:"450 HP",drive:"RWD",transmission:"PDK",description:"A precision-inspired sports car setup.",image:"https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1000&q=85",featured:true,active:true}
 ];
}
function render(){
 const q=$("#searchInput").value.trim().toLowerCase(),cat=$("#typeFilter").value,sort=$("#sortFilter").value;
 let list=vehicles.filter(v=>v.active!==false&&(cat==="all"||v.category===cat)&&`${v.name} ${v.style} ${v.category} ${v.year}`.toLowerCase().includes(q));
 if(sort==="low")list.sort((a,b)=>(a.price||0)-(b.price||0));
 if(sort==="high")list.sort((a,b)=>(b.price||0)-(a.price||0));
 else if(sort==="featured")list.sort((a,b)=>Number(b.featured)-Number(a.featured));
 $("#resultCount").textContent=`${String(list.length).padStart(2,"0")} BUILDS`;
 $("#liveCars").textContent=String(vehicles.filter(v=>v.active!==false).length).padStart(2,"0");
 $("#carGrid").innerHTML=list.length?list.map(v=>`<article class="car-card" tabindex="0" role="button" data-id="${safeText(v.id)}"><div class="car-image"><img src="${safeText(v.image||"")}" alt="${safeText(v.name)}" loading="lazy" onerror="this.style.opacity='.2'"><span class="car-tag">${safeText(v.category||"BUILD")}</span></div><div class="car-body"><div class="car-meta"><span>${safeText(v.year||"CPM2")} / ${safeText(v.style||"CUSTOM")}</span><span>VDS SHOWCASE</span></div><h3>${safeText(v.name)}</h3><p>${safeText(v.description||"CPM2 virtual vehicle showcase.")}</p><div class="car-bottom"><strong class="price">${money(v.price)}</strong><span class="view-link">VIEW DETAILS ↗</span></div></div></article>`).join(""):`<div class="empty-state">NO BUILDS FOUND. TRY ANOTHER SEARCH.</div>`;
 document.querySelectorAll(".car-card").forEach(el=>{const fn=()=>openDetails(el.dataset.id);el.addEventListener("click",fn);el.addEventListener("keydown",e=>{if(e.key==="Enter")fn();});});
}
function openDetails(id){
 const v=vehicles.find(x=>x.id===id);if(!v)return;
 $("#dialogContent").innerHTML=`<img class="dialog-image" src="${safeText(v.image||"")}" alt="${safeText(v.name)}"><div class="dialog-info"><span class="eyebrow">${safeText(v.category||"BUILD")} / VDS SHOWCASE</span><h2>${safeText(v.name)}</h2><p>${safeText(v.description||"")}</p><div class="spec-grid">${[["YEAR",v.year],["POWER / SETUP",v.power],["DRIVETRAIN",v.drive],["TRANSMISSION",v.transmission],["STYLE",v.style],["DISPLAY VALUE",money(v.price)]].map(([k,val])=>`<div class="spec"><small>${k}</small><b>${safeText(val||"Not specified")}</b></div>`).join("")}</div><p class="demo-note">CPM2 virtual showcase only. Display values are informational and do not represent real-world currency or an official game marketplace listing.</p><div class="dialog-actions"><a class="btn btn-primary" href="#contact" id="askAbout">ASK ABOUT THIS BUILD ↗</a></div></div>`;
 $("#carDialog").showModal();
 $("#askAbout").addEventListener("click",()=>{$("#carDialog").close();$("#inquiryForm").elements.message.value=`Hi VDS Garage, I'm interested in the ${v.name} showcase. Please share more details.`;});
 if(analyticsReady) addDoc(collection(db,"siteEvents"),{type:"vehicle_view",vehicleId:id,createdAt:serverTimestamp()}).catch(()=>{});
}
async function loadCars(){
 try{
  const snap=await getDocs(query(collection(db,"cars"),where("active","==",true)));
  vehicles=snap.docs.map(d=>({id:d.id,...d.data()}));
  if(!vehicles.length)vehicles=placeholderCars();
 }catch(err){console.warn("Firebase inventory unavailable; showing preview inventory.",err);vehicles=placeholderCars();$("#inventoryNote").textContent="Preview inventory is shown because Firebase is not configured or the connection is unavailable. Follow README setup steps to connect live listings.";}
 render();
}
async function recordEvent(type,extra={}){
 if(!analyticsReady)return;
 try{await addDoc(collection(db,"siteEvents"),{type,...extra,createdAt:serverTimestamp()});}catch(e){console.warn("Analytics event not saved",e);}
}
$("#searchInput").addEventListener("input",render);$("#typeFilter").addEventListener("change",render);$("#sortFilter").addEventListener("change",render);
$("#dialogClose").addEventListener("click",()=>$("#carDialog").close());
$("#carDialog").addEventListener("click",e=>{if(e.target===$("#carDialog"))$("#carDialog").close();});
$("#menuToggle").addEventListener("click",()=>$("#mainNav").classList.toggle("open"));
$("#mainNav").querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>$("#mainNav").classList.remove("open")));
$("#year").textContent=new Date().getFullYear();
const socialNames={facebook:"FACEBOOK",instagram:"INSTAGRAM",tiktok:"TIKTOK",youtube:"YOUTUBE"};
$("#socialLinks").innerHTML=Object.entries(socialLinks).filter(([,url])=>url).map(([k,url])=>`<a href="${safeText(url)}" target="_blank" rel="noopener noreferrer">${socialNames[k]} ↗</a>`).join("");
$("#inquiryForm").addEventListener("submit",async e=>{
 e.preventDefault();const form=e.currentTarget;if(!form.reportValidity())return;
 const data=Object.fromEntries(new FormData(form).entries()),btn=form.querySelector("button[type=submit]"),status=$("#formMessage");
 btn.disabled=true;btn.textContent="SENDING…";
 try{
  await addDoc(collection(db,"inquiries"),{name:data.name.trim(),email:data.email.trim(),interest:data.interest,message:data.message.trim(),status:"new",source:new URLSearchParams(location.search).get("utm_source")||"website",createdAt:serverTimestamp()});
  await recordEvent("inquiry_submitted",{interest:data.interest});
  status.textContent="Thank you! Your message has been sent to VDS Garage. We'll get back to you by email.";
  form.reset();
 }catch(err){console.error(err);status.textContent="We couldn't submit your message. Please email "+publicContactEmail+" directly. Check Firebase setup if you manage this site.";}
 finally{btn.disabled=false;btn.innerHTML='SEND MESSAGE <b>↗</b>';}
});
loadCars();
