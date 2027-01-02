import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import "./gamer.css";
import "./themes.css";
import App from "./components/App"; // ✅ Εδώ δεν πρέπει να υπάρχει "./components/components"

// Κοινά θέματα/φόντα (repo «koina»). usage:false: κανένας κωδικός συσκευής. counts:true: μόνο αθροίσματα ανά μέρα.
// Στέλνονται μόνο ανώνυμα σφάλματα και «πόσες φορές», ποτέ ποιος (και μόνο από το κανονικό site), σε μικρό Worker στο Cloudflare.
if (window.Koina) {
  window.Koina.init({ app: "Play and Learn", ver: "v11", ls: "playandlearn", themeKey: "playandlearn-theme", fxKey: "playandlearn-fx", defaultTheme: "neon", 
    stats: process.env.NODE_ENV === "production", usage: false, counts: true, ping: "https://playandlearn-errors.pantelisxa.workers.dev/" });
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Εγκατάσταση στο κινητό και λειτουργία χωρίς ίντερνετ (μόνο στο κανονικό site, όχι στη δοκιμή)
if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
