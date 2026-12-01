// 1) Create a Firebase project at https://console.firebase.google.com/
// 2) Register a Web App and copy its config values below.
// Do not put service-account credentials or private API secrets in this file.
// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyCa1S8uE4-t3CY5pRfPe0NOKJHBrLjUatY",
  authDomain: "vdsgarage-b9e18.firebaseapp.com",
  projectId: "vdsgarage-b9e18",
  storageBucket: "vdsgarage-b9e18.firebasestorage.app",
  messagingSenderId: "447387048806",
  appId: "1:447387048806:web:4c37ef82a2ca2f870346a7",
  measurementId: "G-7VGZ1MS6WV"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

// Public contact email shown to customers / used for reference.
export const publicContactEmail = "markyrenz4@gmail.com";
export const currencySymbol = "₱";
export const socialLinks = {
  facebook: "",  // e.g. https://facebook.com/your-page
  instagram: "",
  tiktok: "",
  youtube: ""
};
// 1) Create a Firebase project at https://console.firebase.google.com/
// 2) Register a Web App and copy its config values below.
// Do not put service-account credentials or private API secrets in this file.
export const firebaseConfig = {
  apiKey: "AIzaSyCa1S8uE4-t3CY5pRfPe0NOKJHBrLjUatY",
  authDomain: "vdsgarage-b9e18.firebaseapp.com",
  projectId: "vdsgarage-b9e18",
  storageBucket: "vdsgarage-b9e18.firebasestorage.app",
  messagingSenderId: "447387048806",
  appId: "1:447387048806:web:4c37ef82a2ca2f870346a7",
  measurementId: "G-7VGZ1MS6WV"
};

// Public contact email shown to customers / used for reference.
export const publicContactEmail = "markyrenz4@gmail.com";
export const currencySymbol = "₱";
export const socialLinks = {
  facebook: "",  // e.g. https://facebook.com/your-page
  instagram: "",
  tiktok: "",
  youtube: ""
};
