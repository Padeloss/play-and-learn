// Koina — κοινά κομμάτια για όλες τις εφαρμογές του Padelis (OikoBox, Compania, Play and Learn).
// ΜΗΝ το αλλάζεις μέσα σε μια εφαρμογή: άλλαξέ το στο repo «koina» και πέρασέ το με tools/sync.mjs.
// Απλό αρχείο, χωρίς build και χωρίς βιβλιοθήκες· δουλεύει και σε React (φορτώνεται ως <script>).
//
// Χρήση:  Koina.init({ app: "Compania", ver: "v27", ls: "compania", themeKey: "parea-theme", fxKey: "parea-fx", defaultTheme: "winter" });
// Μετά:   Koina.theme.set("sea") · Koina.stats.toggle() · Koina.feedback.compose({...}) · Koina.sig()
(function (root) {
  "use strict";
  const KOINA_VER = "6";

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  };

  const cfg = {
    app: "App",            // όνομα εφαρμογής (μπαίνει στο θέμα του email)
    ver: "v0",             // έκδοση εφαρμογής, π.χ. "v27"
    ls: "koina",           // πρόθεμα για localStorage (π.χ. "compania" → "compania-stats")
    themeKey: "",          // αν η εφαρμογή είχε ήδη δικό της κλειδί θέματος, το κρατάμε (όποιος διάλεξε θέμα δεν το χάνει)
    fxKey: "",
    themeAttr: "theme",    // data-theme (Compania) ή data-skin (OikoBox)
    defaultTheme: "neon",
    legacyThemes: { xmas: "winter" },
    ping: "api/ping",      // πού πάει η ανώνυμη μέτρηση
    contact: "api/contact",
    errors: true,          // στέλνει σφάλματα (χωρίς κωδικό συσκευής)
    usage: true,           // false = μόνο σφάλματα, καμία μέτρηση χρήσης και κανένας κωδικός συσκευής
    counts: false,         // true = ανώνυμα αθροίσματα χωρίς κωδικό συσκευής (Koina.count), για εφαρμογές με παιδιά (Play and Learn)
    stats: true,           // false = καμία μέτρηση και κανένα σφάλμα δεν στέλνεται (π.χ. εφαρμογή χωρίς κοινό server, όπως το Play and Learn στο Vercel)
  };

  // ---------- 🎨 θέματα: ίδια λίστα σε όλες τις εφαρμογές ----------
  // [κλειδί, εικονίδιο, ελληνικά, αγγλικά, χρώμα γραμμής κινητού]
  const THEMES = [
    ["neon", "✨", "Νεόν", "Neon", "#050912"], ["aura", "💜", "Αύρα", "Aura", "#EDF0FA"], ["sea", "🌊", "Θάλασσα", "Sea", "#EEF3F4"], ["olive", "🫒", "Ελιά", "Olive", "#F2F2EA"],
    ["peach", "🍑", "Ροδάκινο", "Peach", "#FCF3EE"], ["night", "🌙", "Νύχτα", "Night", "#0E1418"], ["winter", "❄", "Χειμώνας", "Winter", "#06140D"],
    ["spring", "🌸", "Άνοιξη", "Spring", "#0E1A15"], ["summer", "☀️", "Καλοκαίρι", "Summer", "#06192B"], ["autumn", "🍂", "Φθινόπωρο", "Autumn", "#1A0F08"]];
  // εφέ ανά θέμα: [σύμβολο, πόσα, 1 = ανεβαίνουν (φυσαλίδες)]
  const THEME_FX = { winter: ["❄", 22, 0], spring: ["🌸", 16, 0], autumn: ["🍂", 16, 0], summer: ["○", 18, 1] };
  const LIGHT = ["aura", "sea", "olive", "peach"];

  const k = (name) => cfg.ls + "-" + name;
  const themeKey = () => cfg.themeKey || k("theme");
  const fxKey = () => cfg.fxKey || k("fx");
  function normTheme(v) {
    if (v && cfg.legacyThemes[v]) v = cfg.legacyThemes[v];
    return THEMES.some((x) => x[0] === v) ? v : cfg.defaultTheme;
  }
  let THEME = "neon", FX_ON = true;

  function reducedMotion() { return !!(root.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); }
  function applyTheme() {
    const html = document.documentElement;
    html.setAttribute("data-" + cfg.themeAttr, THEME);
    const mc = document.querySelector('meta[name="theme-color"]');
    if (mc) mc.setAttribute("content", (THEMES.find((x) => x[0] === THEME) || THEMES[0])[4]);
    const FX = THEME_FX[THEME], cur = document.getElementById("snow");
    if (cur && (!FX || !FX_ON || cur.dataset.s !== THEME)) cur.remove();
    if (!FX || !FX_ON || document.getElementById("snow") || !document.body) return;
    const sn = document.createElement("div"); sn.id = "snow"; sn.dataset.s = THEME; sn.setAttribute("aria-hidden", "true");
    for (let i = 0; i < FX[1]; i++) {
      const f = document.createElement("i"); f.textContent = FX[0]; if (FX[2]) f.className = "up";
      f.style.left = Math.round(Math.random() * 100) + "%"; f.style.fontSize = 10 + Math.round(Math.random() * 14) + "px";
      f.style.animationDuration = 9 + Math.round(Math.random() * 12) + "s"; f.style.animationDelay = -Math.round(Math.random() * 20) + "s";
      f.style.setProperty("--dx", Math.round(Math.random() * 90 - 45) + "px"); f.style.setProperty("--y", Math.round(Math.random() * 90) + "%");
      sn.appendChild(f);
    }
    document.body.appendChild(sn);
  }
  const theme = {
    list: (lang) => THEMES.map((x) => ({ key: x[0], icon: x[1], name: lang === "en" ? x[3] : x[2], color: x[4], light: LIGHT.includes(x[0]), fx: !!THEME_FX[x[0]] })),
    get: () => THEME,
    set(v) { THEME = normTheme(v); store.set(themeKey(), THEME); applyTheme(); return THEME; },
    hasFx: (v) => !!THEME_FX[v || THEME],
    fx: () => FX_ON && !reducedMotion(),
    fxOn: () => FX_ON,
    setFx(on) { FX_ON = !!on; store.set(fxKey(), FX_ON ? "on" : "off"); applyTheme(); },
    apply: applyTheme,
  };

  // ---------- 📊 ανώνυμη μέτρηση χρήσης και σφαλμάτων ----------
  // Μία φορά τη μέρα: τυχαίος κωδικός συσκευής, έκδοση, αν άνοιξε από εικονίδιο. Τίποτα άλλο.
  // Σφάλματα: μόνο το τεχνικό μήνυμα και η έκδοση, ΧΩΡΙΣ κωδικό συσκευής (ο server καθαρίζει ξανά συνδέσμους/email/κωδικούς).
  // Όταν ο χρήστης την κλείνει, ο server σβήνει ό,τι έχει για τη συσκευή και δεν στέλνονται ούτε σφάλματα.
  let pinging = false;
  const statsKey = () => k("stats");
  function statsGet() { const o = store.get(statsKey()); return o && typeof o === "object" ? o : {}; }
  function statsSet(o) { return store.set(statsKey(), o); }
  function statsDay() { const d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function standalone() { return !!((root.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone); }
  function post(url, body) { return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
  function statsPing() {
    const o = statsGet(), valid = /^[a-f0-9]{32}$/.test(o.id || "");
    const app = standalone(), mark = statsDay() + cfg.ver + (app ? "a" : "w");
    if (!cfg.stats || !cfg.usage || pinging || (o.off ? !valid : o.day === mark)) return;
    if (!valid) {
      o.id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("");
      if (!statsSet(o)) return; // χωρίς αποθήκευση θα μετρούσε κάθε φορά ως νέα συσκευή
    }
    pinging = true;
    const body = o.off ? { id: o.id, forget: true } : { id: o.id, v: cfg.ver, app: app };
    post(cfg.ping, body).then((r) => {
      pinging = false; if (!r.ok) return;
      const now = statsGet();
      if (body.forget) { if (now.off) statsSet({ off: true }); else statsPing(); }
      else if (now.off) statsPing(); // το έκλεισε όσο στελνόταν
      else statsSet({ id: now.id, day: mark });
    }).catch(() => { pinging = false; });
  }
  const stats = {
    on: () => !statsGet().off,
    toggle() { const o = statsGet(); statsSet(o.off ? { id: o.id } : { id: o.id, off: true }); statsPing(); return !statsGet().off; },
    ping: statsPing,
  };

  // Αθροίσματα ΧΩΡΙΣ κωδικό συσκευής: στέλνεται μόνο «κάποιος άνοιξε» ή «κάποιος έπαιξε το μάθημα <hash>». Δεν μπορεί να φανεί ποιος, ούτε αν είναι ο ίδιος.
  // Στη συσκευή κρατιέται μόνο η τελευταία μέρα που μετρήθηκε (για να μη μετρά δύο φορές την ίδια μέρα). Ο ίδιος διακόπτης τα κλείνει.
  const COUNT_RE = /^[a-z]{2,10}(:[a-f0-9]{8})?$/;
  function count(what) {
    try { if (!cfg.stats || !cfg.counts || statsGet().off || !COUNT_RE.test(what)) return false; post(cfg.ping, { v: cfg.ver, c: what }).catch(() => {}); return true; } catch (e) { return false; }
  }
  function countOpen() {
    if (!cfg.stats || !cfg.counts || statsGet().off) return;
    const last = store.get(k("count-day")), day = statsDay(); if (last === day) return;
    if (!store.set(k("count-day"), day)) return; // χωρίς αποθήκευση θα μετρούσε σε κάθε άνοιγμα
    count("open"); count(last ? "back" : "new"); if (standalone()) count("app");
  }

  const ERR_SENT = new Set();
  const ERR_SKIP = /Failed to fetch|NetworkError|Load failed|network|ResizeObserver|^Script error|AbortError|The operation was aborted|QuotaExceeded/i;
  // Καθάρισμα του μηνύματος λάθους: μένει μόνο το τεχνικό μέρος. Σβήνονται σύνδεσμοι, email, κωδικοί, ΟΛΟΙ οι αριθμοί (ποσά, τηλέφωνα),
  // κείμενο μέσα σε εισαγωγικά που δεν είναι όνομα μεταβλητής, και κάθε ελληνικό κείμενο. Η θέση « @αρχείο:γραμμή:στήλη» μένει.
  function cleanErr(s) {
    s = String(s || "");
    const loc = (s.match(/ @[\w.-]{1,60}:\d{1,7}:\d{1,7}$/) || [""])[0];
    let m = s.slice(0, s.length - loc.length);
    if (/JSON/i.test(m)) m = (/^\(promise\)/.test(m) ? "(promise) " : "") + "JSON parse error"; // ο browser βάζει μέσα κομμάτι από τα δεδομένα
    m = m.replace(/https?:\/\/\S+/gi, "<url>")
      .replace(/[^\s@'"<>]+@[^\s@'"<>]+/g, "<email>")
      .replace(/#(?!\d{1,3};)\S+/g, "#")
      .replace(/(^|[\s(:])(evaluating )?(["'`])(.*?)\3(?=$|[\s).,:;])/g, (all, pre, ev, q, t) => (ev || /^[a-z_$][\w$.]{0,40}$/.test(t) ? all : pre + "<text>"))
      .replace(/[A-Za-z0-9_-]{24,}/g, "<id>")
      .replace(/[^\x00-\x7f]+(?:\s+[^\x00-\x7f]+)*/g, "…")
      .replace(/\d+(?:[.,:/-]\d+)*/g, (d, at, all) => (/React error #$/.test(all.slice(0, at)) ? d : "#"))
      .replace(/[\u0000-\u001f\s]+/g, " ")
      .trim().slice(0, 160);
    return m ? m + loc : "";
  }
  // Για υποσχέσεις (promise): η θέση βγαίνει από την πρώτη γραμμή του stack που είναι δική μας.
  function errAt(r) {
    for (const m of String((r && r.stack) || "").matchAll(/(https?:\/\/[^\s)]+?):(\d+):(\d+)/g)) { try { if (new URL(m[1]).host === location.host) return [m[1], +m[2], +m[3]]; } catch (e) {} }
    return [];
  }
  function errReport(msg, file, line, col) {
    try {
      msg = String(msg || "").slice(0, 300);
      if (!cfg.stats || !cfg.errors || !msg || ERR_SKIP.test(msg) || statsGet().off || ERR_SENT.size >= 5) return;
      if (file && !/^https?:/.test(file)) return; // επεκτάσεις browser κ.λπ.
      if (file) { try { const u = new URL(file); if (u.host !== location.host) return; file = u.pathname.split("/").pop() || "index"; } catch (e) { return; } }
      const text = cleanErr(msg + (file ? " @" + file + ":" + (line || 0) + ":" + (col || 0) : ""));
      if (!text || ERR_SENT.has(text)) return;
      ERR_SENT.add(text);
      post(cfg.ping, { v: cfg.ver, err: text }).catch(() => {});
    } catch (e) {}
  }

  // ---------- ✉️ μήνυμα στον δημιουργό ----------
  // Χωρίς κόστος: ανοίγει την εφαρμογή email του χρήστη με έτοιμο θέμα και κείμενο (mailto).
  // Η διεύθυνση έρχεται από τον server (Secret FEEDBACK_EMAIL), ώστε να μην είναι γραμμένη στον δημόσιο κώδικα.
  const FB_KINDS = [["bug", "🐞 Πρόβλημα", "🐞 Problem"], ["idea", "💡 Ιδέα", "💡 Idea"], ["other", "💬 Άλλο", "💬 Other"]];
  let fbTo = "";
  function device() {
    const u = navigator.userAgent || ""; let os = "?", m;
    if ((m = u.match(/Android ([\d.]+)/))) os = "Android " + m[1];
    else if ((m = u.match(/(?:iPhone|iPad|iPod).*? OS (\d+)_(\d+)/))) os = "iOS " + m[1] + "." + m[2];
    else if (/Windows/.test(u)) os = "Windows"; else if (/Mac OS X|Macintosh/.test(u)) os = "macOS"; else if (/CrOS/.test(u)) os = "ChromeOS"; else if (/Linux/.test(u)) os = "Linux";
    const kind = /iPad|Tablet/.test(u) || (/Android/.test(u) && !/Mobile/.test(u)) ? "tablet" : /Mobi|iPhone|iPod/.test(u) ? "κινητό" : "υπολογιστής";
    const b = /SamsungBrowser\/(\d+)/.exec(u) ? "Samsung Internet " + RegExp.$1 : /EdgA?\/(\d+)/.exec(u) ? "Edge " + RegExp.$1 : /OPR\/(\d+)/.exec(u) ? "Opera " + RegExp.$1
      : /(?:Firefox|FxiOS)\/(\d+)/.exec(u) ? "Firefox " + RegExp.$1 : /(?:CriOS|Chrome)\/(\d+)/.exec(u) ? "Chrome " + RegExp.$1 : /Version\/(\d+).*Safari/.exec(u) ? "Safari " + RegExp.$1 : "?";
    return { device: os + " (" + kind + ")", browser: b };
  }
  const feedback = {
    kinds: (lang) => FB_KINDS.map((x) => ({ key: x[0], label: lang === "en" ? x[2] : x[1] })),
    device,
    loadTo() {
      if (fbTo) return Promise.resolve(fbTo);
      return fetch(cfg.contact, { method: "POST" }).then((r) => r.json()).then((j) => { fbTo = j && typeof j.to === "string" ? j.to : ""; return fbTo; }).catch(() => "");
    },
    // Επιστρέφει { subject, body } ή { error } (το error είναι ελληνικό κλειδί για το t() της εφαρμογής).
    // extra: γραμμές που προσθέτει η εφαρμογή στα τεχνικά (π.χ. «👥 Ρόλος: μέλος»). Ποτέ προσωπικά δεδομένα.
    compose({ kind, text, mail, tech, lang, extra }) {
      text = String(text || "").trim(); mail = String(mail || "").trim();
      if (text.length < 3) return { error: "Γράψε πρώτα το μήνυμά σου.", field: "text" };
      if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return { error: "Το email δεν φαίνεται σωστό (ή άφησέ το κενό).", field: "mail" };
      const kl = (FB_KINDS.find((x) => x[0] === kind) || FB_KINDS[0])[1];
      // Το email γράφεται πάντα στα ελληνικά: το διαβάζει ο δημιουργός.
      const lines = ["Τύπος: " + kl, mail ? "Απάντηση στο: " + mail : "Απάντηση: δεν ζήτησε", "", "ΜΗΝΥΜΑ", text.slice(0, 1500), ""];
      if (tech) {
        const dv = device();
        lines.push("ΤΕΧΝΙΚΑ ΣΤΟΙΧΕΙΑ", "📱 Συσκευή: " + dv.device, "🌐 Browser: " + dv.browser,
          "📲 Άνοιγμα: " + (standalone() ? "εγκατεστημένη εφαρμογή (εικονίδιο)" : "σελίδα μέσα στον browser"),
          "🔢 Έκδοση " + cfg.app + ": " + cfg.ver, "🗣 Γλώσσα: " + (lang === "en" ? "Αγγλικά" : "Ελληνικά"), "🎨 Θέμα: " + THEME, ...(extra || []));
      }
      return { subject: cfg.app + " · " + kl.replace(/^\S+\s/, "") + " · " + text.slice(0, 40).replace(/\s+/g, " "), body: lines.join("\n") };
    },
    mailto(to, msg) { return "mailto:" + to + "?subject=" + encodeURIComponent(msg.subject) + "&body=" + encodeURIComponent(msg.body); },
  };

  // ---------- εκκίνηση ----------
  let started = false;
  function init(c) {
    Object.assign(cfg, c || {});
    THEME = normTheme(store.get(themeKey()));
    FX_ON = store.get(fxKey()) !== "off";
    applyTheme();
    if (!document.body) document.addEventListener("DOMContentLoaded", applyTheme, { once: true });
    if (!started) {
      started = true;
      root.addEventListener("error", (e) => { if (e && e.message) errReport(e.message, e.filename, e.lineno, e.colno); });
      root.addEventListener("unhandledrejection", (e) => { const r = e && e.reason; if (r && (r.code || r.name === "AbortError" || r.name === "NotAllowedError")) return; errReport("(promise) " + (r && r.message ? r.message : String(r)), ...errAt(r)); });
    }
    statsPing(); countOpen();
    return api;
  }

  const api = { version: KOINA_VER, init, theme, stats, feedback, errReport, count, standalone, config: () => Object.assign({}, cfg) };
  root.Koina = api;
})(typeof window !== "undefined" ? window : this);
