import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import "./gamer.css";
import "./themes.css";
import App from "./components/App"; // ✅ Εδώ δεν πρέπει να υπάρχει "./components/components"

// Κοινά θέματα/φόντα (repo «koina»). stats:false: καμία μέτρηση μέχρι να στηθεί κοινή υπηρεσία στο Cloudflare.
if (window.Koina) {
  window.Koina.init({ app: "Play and Learn", ver: "v2", ls: "playandlearn", themeKey: "playandlearn-theme", fxKey: "playandlearn-fx", defaultTheme: "neon", stats: false });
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
