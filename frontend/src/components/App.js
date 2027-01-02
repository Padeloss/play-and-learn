import React, { useCallback, useEffect, useRef, useState } from "react";
import "../index.css";
import { playSound, setVolume } from "../sounds";
import LessonPage from "./LessonPage";
import AdminPage from "./AdminPage";
import ReportButton from "./ReportButton";
import SIG_HTML from "../koinaSig";
import { canSpeak, speak, stopSpeaking } from "../speech";

// Τρόποι παιχνιδιού ("mode"):
//   easy | medium | hard  -> ερωτήσεις μιας δυσκολίας (μαθήματα χωρίς κεφάλαια)
//   c<id>                 -> ένα κεφάλαιο, π.χ. c07 ή c30a
//   all                   -> Επανάληψη όλης της ύλης (τυχαίες ερωτήσεις από όλο το μάθημα)
//   exam                  -> Διαγώνισμα (όπως το all, με περισσότερο χρόνο και βαθμό στα 20)
//
// Διευθύνσεις (κάθε οθόνη έχει δικό της link και αντέχει το refresh):
//   #/                          αρχική
//   #/m/<κλειδί>                οθόνη μαθήματος
//   #/m/<κλειδί>/play/<τρόπος>  κουίζ (π.χ. #/m/e535dba8/play/c07)
//   #/m/<κλειδί>/board/<τρόπος> κατάταξη
//   #/m/<κλειδί>/listen/c<id>   άκου το μάθημα (περίληψη κεφαλαίου)
//   #/admin                     κρυφή σελίδα διαχείρισης της κατάταξης
const LEVELS = {
  easy: { label: "Εύκολο", emoji: "🟢" },
  medium: { label: "Μέτριο", emoji: "🟡" },
  hard: { label: "Δύσκολο", emoji: "🔴" },
};

const ICONS = {
  "Αρχαία": "🏛️",
  "Ελένη": "🎭",
  "Βιολογία": "🧬",
  "Γεωγραφία": "🌍",
  "Ιστορία": "📜",
  "Νεοελληνική Γλώσσα": "📖",
  "Γλώσσα": "✏️",
  "Μαθηματικά": "🔢",
  "Φυσική": "⚛️",
  "Χημεία": "⚗️",
};

const SECONDS_PER_QUESTION = 20;
const SECONDS_PER_EXAM_QUESTION = 30;
const REVIEW_QUESTIONS = 20; // για «Επανάληψη όλης της ύλης» και «Διαγώνισμα»
const BASE_POINTS = 100; // για σωστή απάντηση
const SPEED_POINTS = 100; // επιπλέον, ανάλογα με το πόσο γρήγορα απάντησες

// Επιλογές χρόνου. Το μπόνους ταχύτητας μετριέται ΠΑΝΤΑ με τον κανονικό χρόνο,
// ώστε η κατάταξη να είναι δίκαιη: με περισσότερο χρόνο ή χωρίς χρόνο δεν χάνεις
// την ερώτηση, αλλά το μπόνους είναι το ίδιο με όλους.
const TIME_OPTIONS = {
  normal: { label: "Κανονικός", factor: 1 },
  extra: { label: "Διπλάσιος", factor: 2 },
  off: { label: "Χωρίς όριο", factor: Infinity },
};

const BEST_KEY = "playandlearn-best-v3";
const NAME_KEY = "playandlearn-name";
const SOUND_KEY = "playandlearn-sound";
// Σελίδα ανοιγμένη μέσα από Viber, Facebook, Instagram κ.λπ.: έχουν δικό τους browser με ξεχωριστή
// μνήμη (τα αστεράκια χάνονται) και δεν επιτρέπουν εγκατάσταση.
function insideOtherApp() {
  const ua = navigator.userAgent || "";
  if (/FBAN|FBAV|FB_IAB|Instagram|Viber|Messenger|TikTok|musical_ly|BytedanceWebview|Line\//i.test(ua)) return true;
  if (/Android/i.test(ua)) return /; wv\)/.test(ua);
  return /iPhone|iPad/.test(ua) && !/Safari\//.test(ua);
}

// Μπανεράκι «Νέο» στην αρχική. Για νέο μήνυμα άλλαξε το id και το κείμενο· null = κανένα μπανεράκι.
// Βγαίνει μόνο με το «ναι» του Padelis. Με άνοιγμα ή ✕ δεν ξαναβγαίνει σε αυτή τη συσκευή.
const NEWS = { id: "2026-12-akou", icon: "🎧", text: "Νέο! Άκου το μάθημα σαν ιστορία" };
const NEWS_KEY = "playandlearn-news";
const TAB_KEY = "playandlearn-tab";
const TIME_KEY = "playandlearn-time";
// Όνομα για δοκιμές: παίζεις κανονικά, αλλά το σκορ ΔΕΝ μπαίνει στην κατάταξη
const TEST_NAME = "*5";
const DEVICE_KEY = "playandlearn-device"; // τυχαίο αναγνωριστικό αυτής της συσκευής (για τα ονόματα)
const PROGRESS_KEY = "playandlearn-progress"; // καλύτερο ποσοστό σωστών ανά κεφάλαιο/τρόπο (για τα αστεράκια)
const MISTAKES_KEY = "playandlearn-mistakes"; // «Τα λάθη μου»: ερωτήσεις που χάθηκαν, ανά μάθημα
const VOLUME_KEY = "playandlearn-volume";
const MAX_MISTAKES = 200; // ανά μάθημα
const TEXT_KEY = "playandlearn-textsize";
const TEXT_SIZES = [
  { percent: 100, label: "Κανονικά γράμματα" },
  { percent: 118, label: "Μεγάλα γράμματα" },
  { percent: 136, label: "Πολύ μεγάλα γράμματα" },
];
const PINS_KEY = "playandlearn-pins"; // οι κωδικοί των ονομάτων που έχει αυτή η συσκευή
const DAILY_KEY = "playandlearn-daily"; // «Καθημερινή πρόκληση»: { last, streak, max, correct, total }, μόνο στη συσκευή
const DAILY_QUESTIONS = 5;
const PICKS_KEY = "playandlearn-picks"; // επιλεγμένα κεφάλαια ανά μάθημα (για το διαγώνισμα)

// Ίδιο όνομα με άλλη γραφή (κεφαλαία, τόνοι, τελικό σ) = ίδιο όνομα (όπως και στον server)
function normName(n) {
  return String(n || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/ς/g, "σ")
    .replace(/\s+/g, " ")
    .trim();
}

function deviceToken() {
  let t = readStorage(DEVICE_KEY, "");
  if (!/^[A-Za-z0-9-]{16,64}$/.test(t)) {
    t =
      window.crypto && window.crypto.randomUUID
        ? window.crypto.randomUUID()
        : Array.from({ length: 32 }, () => Math.floor(Math.random() * 36).toString(36)).join("");
    writeStorage(DEVICE_KEY, t);
  }
  return t;
}

// ---------- Βοηθητικά ----------

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// "3. Κείμενο" -> "Κείμενο"
function cleanChoice(text) {
  return String(text).replace(/^\s*\d+[.)]\s*/, "");
}

function prepareQuestions(raw) {
  return shuffle(raw).map((q) => {
    const correctIndex = parseInt(q.answer, 10) - 1;
    const choices = q.choices.map((c, i) => ({
      text: cleanChoice(c),
      correct: i === correctIndex,
    }));
    return { question: q.question, choices: shuffle(choices), sos: Boolean(q.sos), why: q.why || "" };
  });
}

// ---------- Καθημερινή πρόκληση ----------

// Η μέρα στην ώρα της συσκευής, π.χ. "2027-01-02" (shift = -1: χθες)
function dayOf(shift = 0, from) {
  const d = from ? new Date(`${from}T12:00:00`) : new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + shift);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Σταθεροί «τυχαίοι» αριθμοί: ίδια μέρα και τάξη = ίδιες ερωτήσεις σε όλα τα παιδιά, χωρίς server
function seededRandom(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Το σερί που ισχύει σήμερα: μετρά μόνο αν έπαιξε σήμερα ή χθες
function streakNow(daily) {
  return daily && (daily.last === dayOf() || daily.last === dayOf(-1)) ? daily.streak : 0;
}

function daysText(n) {
  return n === 1 ? "1 μέρα" : `${n} μέρες`;
}

function readStorage(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* δεν πειράζει */
  }
}

// Emoji μόνο για εμφάνιση — ο αναγνώστης οθόνης δεν τα διαβάζει
function Icon({ children }) {
  return (
    <span className="emoji" aria-hidden="true">
      {children}
    </span>
  );
}

function iconOf(subject) {
  return ICONS[subject.name] || "📘";
}

// Διαγώνισμα/επανάληψη με επιλεγμένα κεφάλαια: mode = "<exam|all>:<id>,<id>,…" και προαιρετικά ":sos"
function parseSel(mode) {
  const parts = String(mode || "").split(":");
  if (parts.length < 2) return null;
  return { base: parts[0], ids: parts[1].split(",").filter(Boolean), sos: parts[2] === "sos" };
}

function selMode(base, ids, sos) {
  return `${base}:${ids.join(",")}${sos ? ":sos" : ""}`;
}

function chapterOf(subject, mode) {
  if (!mode || mode[0] !== "c") return null;
  return subject.chapters.find((c) => `c${c.id}` === mode) || null;
}

function isValidMode(subject, mode) {
  if (mode === subject.reviewMode || mode === "mistakes") return true;
  const sel = parseSel(mode);
  if (sel) {
    return (
      sel.base === subject.reviewMode &&
      sel.ids.length > 0 &&
      sel.ids.every((id) => subject.chapters.some((c) => c.id === id))
    );
  }
  if (LEVELS[mode]) return subject.levels.some((l) => l.level === mode);
  return Boolean(chapterOf(subject, mode));
}

function modeLabel(subject, mode) {
  const sel = parseSel(mode);
  if (sel) {
    const nums = sel.ids.map((id) => (subject.chapters.find((c) => c.id === id) || {}).num);
    const list = nums.length > 6 ? `${nums.slice(0, 6).join(", ")}… (${nums.length})` : nums.join(", ");
    return `${sel.base === "exam" ? subject.examTitle : "Επανάληψη"} · Κεφ. ${list}${sel.sos ? " · μόνο SOS" : ""}`;
  }
  if (mode === "exam") return subject.examTitle;
  if (mode === "day") return `${DAILY_QUESTIONS} ερωτήσεις της ημέρας`;
  if (mode === "mistakes") return "Τα λάθη μου";
  if (mode === "all") return "Επανάληψη όλης της ύλης";
  if (LEVELS[mode]) return LEVELS[mode].label;
  const ch = chapterOf(subject, mode);
  return ch ? `Κεφ. ${ch.num}: ${ch.title}` : mode;
}

function modeEmoji(mode) {
  const sel = parseSel(mode);
  if (sel) return modeEmoji(sel.base);
  if (mode === "exam") return "📝";
  if (mode === "mistakes") return "🔁";
  if (mode === "all") return "📚";
  if (LEVELS[mode]) return LEVELS[mode].emoji;
  return "📖";
}

// Όλοι οι τρόποι παιχνιδιού ενός μαθήματος, με τη σειρά που εμφανίζονται
function modesOf(subject) {
  return [
    subject.reviewMode,
    ...subject.chapters.map((c) => `c${c.id}`),
    ...subject.levels.map((l) => l.level),
  ];
}

function boardKey(subject, mode) {
  return `${subject.key}-${mode}`;
}

// Αστεράκια από το καλύτερο ποσοστό σωστών: 50% = 1, 80% = 2, 100% = 3
function starsOf(percent) {
  if (percent === undefined) return 0;
  return percent >= 100 ? 3 : percent >= 80 ? 2 : percent >= 50 ? 1 : 0;
}

function Stars({ percent }) {
  if (percent === undefined) return null;
  const n = starsOf(percent);
  return (
    <span className="stars" aria-label={`${n} από 3 αστέρια (καλύτερο ${percent}%)`} title={`Καλύτερο: ${percent}%`}>
      {"★".repeat(n)}
      <span className="stars-off">{"★".repeat(3 - n)}</span>
    </span>
  );
}

// Βαθμός στα 20, με ένα δεκαδικό (π.χ. 17,5)
function gradeOf20(correct, total) {
  const g = Math.round((correct / total) * 20 * 10) / 10;
  return String(g).replace(".", ",");
}

async function fetchJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error();
  return r.json();
}

async function fetchBoard(key) {
  const data = await fetchJson(`/api/scores?key=${encodeURIComponent(key)}`);
  return data.scores || [];
}

// ---------- Διευθύνσεις (hash) ----------

function parseHash(hash) {
  const parts = String(hash || "")
    .replace(/^#\/?/, "")
    .split("/")
    .filter(Boolean)
    .map((p) => decodeURIComponent(p));
  if (parts[0] === "admin") return { screen: "admin" };
  if (parts[0] === "scores") return { screen: "scores" };
  if (parts[0] !== "m" || !parts[1]) return { screen: "home" };
  const key = parts[1];
  if (key.startsWith("daily-")) {
    return parts[2] === "play" ? { screen: "play", key, mode: "day" } : { screen: "home" };
  }
  if (["play", "board", "listen"].includes(parts[2]) && parts[3]) {
    return { screen: parts[2], key, mode: parts[3] };
  }
  return { screen: "subject", key };
}

function hashOf(route) {
  if (route.screen === "home") return "#/";
  if (route.screen === "admin") return "#/admin";
  if (route.screen === "scores") return "#/scores";
  if (route.screen === "subject") return `#/m/${route.key}`;
  return `#/m/${route.key}/${route.screen}/${route.mode}`;
}

// Η οθόνη «από πάνω»: κουίζ/κατάταξη -> μάθημα -> αρχική
function parentOf(route) {
  if (String(route.key || "").startsWith("daily-")) return { screen: "home" };
  if (["play", "board", "listen"].includes(route.screen)) {
    return { screen: "subject", key: route.key };
  }
  return { screen: "home" };
}

function sameRoute(a, b) {
  return hashOf(a) === hashOf(b);
}

// ---------- Πίνακας κατάταξης ----------

function Leaderboard({ scores, loading, error, highlight }) {
  if (loading) return <p className="muted">Φόρτωση κατάταξης…</p>;
  if (error) return <p className="muted">{error}</p>;
  if (!scores || scores.length === 0) {
    return <p className="muted">Δεν υπάρχει ακόμα κανένα σκορ. Γίνε ο πρώτος!</p>;
  }
  const medals = ["🥇", "🥈", "🥉"];
  return (
    <ol className="board">
      {scores.map((s, i) => (
        <li key={`${s.time}-${i}`} className={highlight === i + 1 ? "me" : ""}>
          <span className="pos">
            {medals[i] ? (
              <>
                <Icon>{medals[i]}</Icon>
                <span className="sr-only">{i + 1}η θέση</span>
              </>
            ) : (
              i + 1
            )}
          </span>
          <span className="who">{s.name}</span>
          <span className="pts">
            {s.points} π. <small>({s.correct}/{s.total})</small>
          </span>
        </li>
      ))}
    </ol>
  );
}

// ---------- Παράθυρο επιβεβαίωσης εξόδου από το κουίζ ----------

function LeaveDialog({ open, isExam, onStay, onLeave }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      if (typeof d.showModal === "function") d.showModal();
      else d.setAttribute("open", "");
    }
    if (!open && d.open) {
      if (typeof d.close === "function") d.close();
      else d.removeAttribute("open");
    }
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="leave-title"
      onCancel={(e) => {
        e.preventDefault(); // Esc = μένω
        onStay();
      }}
    >
      <h2 id="leave-title">Να βγεις από {isExam ? "το διαγώνισμα" : "το κουίζ"};</h2>
      <p>Η πρόοδός σου θα χαθεί και το σκορ δεν θα μπει στην κατάταξη.</p>
      <div className="actions dialog-actions">
        <button className="primary" onClick={onStay} autoFocus>
          Συνέχισε το κουίζ
        </button>
        <button className="secondary" onClick={onLeave}>
          Έξοδος
        </button>
      </div>
    </dialog>
  );
}

// ---------- Εφαρμογή ----------

function App() {
  const [groups, setGroups] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [tab, setTab] = useState(() => readStorage(TAB_KEY, 0));
  const [name, setName] = useState(() => readStorage(NAME_KEY, ""));
  const [soundOn, setSoundOn] = useState(() => readStorage(SOUND_KEY, true));
  const [timeMode, setTimeMode] = useState(() => {
    const t = readStorage(TIME_KEY, "normal");
    return TIME_OPTIONS[t] ? t : "normal";
  });
  const [best, setBest] = useState(() => readStorage(BEST_KEY, {}));
  const [daily, setDaily] = useState(() => readStorage(DAILY_KEY, null));
  const [progress, setProgress] = useState(() => readStorage(PROGRESS_KEY, {}));
  const [mistakeBank, setMistakeBank] = useState(() => readStorage(MISTAKES_KEY, {}));
  const [volume, setVolumeState] = useState(() => readStorage(VOLUME_KEY, 0.8));
  // Μέγεθος γραμμάτων και ανάγνωση φωναχτά
  const [textSize, setTextSize] = useState(() => {
    const n = readStorage(TEXT_KEY, 0);
    return TEXT_SIZES[n] ? n : 0;
  });
  const [reading, setReading] = useState(false);
  const [noVoice, setNoVoice] = useState(false);
  const [bookmarkHelp, setBookmarkHelp] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  // Θέματα (koina) και εγκατάσταση στο κινητό (PWA)
  const [themePanel, setThemePanel] = useState(false);
  // Ο καινούργιος χρήστης (χωρίς όνομα και χωρίς πρόοδο) δεν βλέπει το μπανεράκι
  const [showNews, setShowNews] = useState(() => {
    if (!NEWS || readStorage(NEWS_KEY, "") === NEWS.id) return false;
    const known = readStorage(NAME_KEY, "") || Object.keys(readStorage(PROGRESS_KEY, {})).length > 0;
    if (!known) writeStorage(NEWS_KEY, NEWS.id);
    return Boolean(known);
  });
  const [theme, setThemeState] = useState(() => (window.Koina ? window.Koina.theme.get() : "neon"));
  const [errorsOn, setErrorsOn] = useState(() => (window.Koina ? window.Koina.stats.on() : false));
  const [fxOn, setFxOn] = useState(() => (window.Koina ? window.Koina.theme.fxOn() : true));
  const [installEvt, setInstallEvt] = useState(null);
  const [installHelp, setInstallHelp] = useState(false);
  const [isApp, setIsApp] = useState(
    () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true
  );
  const [inApp, setInApp] = useState(() => !isApp && insideOtherApp());
  // «Τα σκορ μου»: έρχονται από τον διακομιστή (ίδια σε κάθε συσκευή του παίκτη)
  const [myScores, setMyScores] = useState(null);
  const [myScoresLoading, setMyScoresLoading] = useState(false);
  const [myScoresError, setMyScoresError] = useState("");
  const [nameBlocked, setNameBlocked] = useState(false); // το όνομα δεν επιτρέπεται στην κατάταξη
  const [nameError, setNameError] = useState("");
  // κατάσταση ονόματος: "" (άγνωστη) | "free" | "mine" | "taken"
  const [nameStatus, setNameStatus] = useState("");
  const [pins, setPins] = useState(() => readStorage(PINS_KEY, {}));
  const [pinInput, setPinInput] = useState("");
  const [claimError, setClaimError] = useState("");
  const [claiming, setClaiming] = useState(false);
  const [newPin, setNewPin] = useState(""); // κωδικός που μόλις δόθηκε (οθόνη αποτελέσματος)
  // επιλεγμένα κεφάλαια για διαγώνισμα/επανάληψη, ανά μάθημα: { <κλειδί μαθήματος>: [ids] }
  const [picks, setPicks] = useState(() => readStorage(PICKS_KEY, {}));
  const [sosOnly, setSosOnly] = useState(false);

  // ποια οθόνη δείχνουμε — διαβάζεται από τη διεύθυνση
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  const [leaveTarget, setLeaveTarget] = useState(null); // πού θέλει να πάει όταν ρωτάμε «να βγεις;»

  // κουίζ
  const [quiz, setQuiz] = useState(null); // { key, mode, questions } ή null
  const [quizError, setQuizError] = useState("");
  const [current, setCurrent] = useState(0);
  const [picked, setPicked] = useState(null); // index, ή -1 αν τελείωσε ο χρόνος
  const [correctCount, setCorrectCount] = useState(0);
  const [points, setPoints] = useState(0);
  const [lastGain, setLastGain] = useState(0);
  const [timeLeft, setTimeLeft] = useState(SECONDS_PER_QUESTION);
  const [finished, setFinished] = useState(false);
  const [history, setHistory] = useState([]); // για την επανάληψη των λαθών

  // κατάταξη
  const [board, setBoard] = useState(null);
  const [boardLoading, setBoardLoading] = useState(false);
  const [boardError, setBoardError] = useState("");
  const [myRank, setMyRank] = useState(0);

  const questionStart = useRef(0);
  const lastTick = useRef(0);
  const pausedAt = useRef(0); // ο χρόνος σταματά όσο διαβάζεται η ερώτηση την πρώτη φορά
  const readOnce = useRef(false);
  const questionHeading = useRef(null);
  const nextButton = useRef(null);

  // Βρες το μάθημα από το κλειδί της διεύθυνσης
  const findSubject = useCallback(
    (key) => {
      if (!groups || !key) return null;
      for (const g of groups) {
        if (g.daily.key === key) return g.daily;
        const s = g.subjects.find((x) => x.key === key);
        if (s) return s;
      }
      return null;
    },
    [groups]
  );

  const subject =
    route.screen === "home" || route.screen === "admin" || route.screen === "scores" ? null : findSubject(route.key);
  const routeSel = parseSel(route.mode);
  const isExam = route.mode === "exam" || Boolean(routeSel && routeSel.base === "exam");
  const baseSeconds = isExam ? SECONDS_PER_EXAM_QUESTION : SECONDS_PER_QUESTION;
  const limitSeconds = baseSeconds * TIME_OPTIONS[timeMode].factor;
  const quizReady =
    route.screen === "play" && quiz && quiz.key === route.key && quiz.mode === route.mode;
  // Το κουίζ «κρατάει» πρόοδο που θα χαθεί αν φύγει ο παίκτης
  const inProgress = Boolean(quizReady && !finished && (current > 0 || picked !== null));
  const inProgressRef = useRef(false);
  inProgressRef.current = inProgress;
  const routeRef = useRef(route);
  routeRef.current = route;

  useEffect(() => {
    fetchJson("/lessons/index.json")
      .then((data) => {
        // κάθε μάθημα «ξέρει» αν η τάξη του έχει διαγώνισμα, και ποιο θέμα ήχων έχει
        const withFlags = data.map((g, gi) => ({
          ...g,
          daily: {
            key: `daily-${gi}`,
            name: "Καθημερινή πρόκληση",
            grade: g.title,
            sound: g.sound || "kids",
            reviewMode: "day",
            daily: true,
            chapters: [],
            levels: [],
            pool: g.subjects,
          },
          subjects: g.subjects.map((s) => ({
            ...s,
            examTitle: g.examTitle,
            reviewMode: g.exam ? "exam" : "all",
            sound: g.sound || "kids",
          })),
        }));
        setGroups(withFlags);
      })
      .catch(() => setLoadError("Δεν φορτώθηκαν τα μαθήματα. Έλεγξε τη σύνδεση και δοκίμασε ξανά."));
  }, []);

  useEffect(() => writeStorage(NAME_KEY, name), [name]);

  // Έλεγχος ονόματος στον server (ίδια λίστα με αυτή που ελέγχει την κατάταξη)
  const checkName = useCallback((value) => {
    const n = String(value || "").trim();
    setClaimError("");
    setPinInput("");
    if (!n || n === TEST_NAME) {
      setNameBlocked(false);
      setNameError("");
      setNameStatus("");
      return;
    }
    fetchJson(
      `/api/scores?checkName=${encodeURIComponent(n)}&token=${encodeURIComponent(deviceToken())}`
    )
      .then((d) => {
        setNameStatus(d.status || "");
        setNameBlocked(!d.ok);
        setNameError(d.ok ? "" : "Αυτό το όνομα δεν επιτρέπεται. Γράψε το μικρό σου όνομα ή ένα ευγενικό παρατσούκλι.");
      })
      .catch(() => {
        /* αν δεν απαντά ο server, ο έλεγχος γίνεται ξανά στην αποθήκευση του σκορ */
      });
  }, []);
  useEffect(() => {
    checkName(readStorage(NAME_KEY, ""));
  }, [checkName]);
  useEffect(() => writeStorage(PINS_KEY, pins), [pins]);
  useEffect(() => writeStorage(MISTAKES_KEY, mistakeBank), [mistakeBank]);
  useEffect(() => {
    writeStorage(VOLUME_KEY, volume);
    setVolume(volume);
  }, [volume]);

  useEffect(() => {
    writeStorage(TEXT_KEY, textSize);
    document.documentElement.style.fontSize = `${TEXT_SIZES[textSize].percent}%`;
  }, [textSize]);

  // «Τα σκορ μου»: φόρτωσε από τον διακομιστή όταν ανοίγει η οθόνη
  const scoresPlayer = route.screen === "scores" ? name.trim() : "";
  useEffect(() => {
    if (route.screen !== "scores") return;
    setMyScores(null);
    setMyScoresError("");
    if (!scoresPlayer || scoresPlayer === TEST_NAME) return;
    let cancelled = false;
    setMyScoresLoading(true);
    fetch(`/api/scores?player=${encodeURIComponent(scoresPlayer)}&token=${encodeURIComponent(deviceToken())}`)
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || "Τα σκορ δεν είναι διαθέσιμα αυτή τη στιγμή.");
        return data.scores || [];
      })
      .then((list) => {
        if (cancelled) return;
        setMyScores(list);
        mergeServerScores(list);
      })
      .catch((e) => !cancelled && setMyScoresError(e.message))
      .finally(() => !cancelled && setMyScoresLoading(false));
    return () => {
      cancelled = true;
    };
  }, [route.screen, scoresPlayer]);

  function mergeServerScores(list) {
    // τα αστεράκια και τα ρεκόρ των κεφαλαίων ενημερώνονται κι εδώ (π.χ. σε νέα συσκευή)
    setBest((b) => {
      const u = { ...b };
      list.forEach((x) => {
        if (u[x.key] === undefined || x.best > u[x.key]) u[x.key] = x.best;
      });
      writeStorage(BEST_KEY, u);
      return u;
    });
    setProgress((p) => {
      const u = { ...p };
      list.forEach((x) => {
        const pct = Math.round((x.correct / x.total) * 100);
        if (u[x.key] === undefined || pct > u[x.key]) u[x.key] = pct;
      });
      writeStorage(PROGRESS_KEY, u);
      return u;
    });
  }

  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault();
      setInstallEvt(e);
    };
    const onInstalled = () => {
      setIsApp(true);
      setInstallEvt(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function installApp() {
    if (installEvt) {
      installEvt.prompt();
      try {
        await installEvt.userChoice;
      } catch {
        /* δεν πειράζει */
      }
      setInstallEvt(null);
    } else {
      setInstallHelp(!installHelp);
    }
  }

  function pickTheme(key) {
    if (!window.Koina) return;
    setThemeState(window.Koina.theme.set(key));
  }

  function closeNews() {
    writeStorage(NEWS_KEY, NEWS.id);
    setShowNews(false);
  }

  function toggleFx() {
    if (!window.Koina) return;
    window.Koina.theme.setFx(!fxOn);
    setFxOn(!fxOn);
  }

  // Σελιδοδείκτης: οι browsers δεν επιτρέπουν σε μια σελίδα να βάλει μόνη της σελιδοδείκτη,
  // οπότε δείχνουμε οδηγίες για τη συσκευή του παιδιού και κουμπί αντιγραφής του συνδέσμου.
  async function copyLink() {
    const url = window.location.origin + "/";
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2500);
    } catch {
      window.prompt("Αντίγραψε τον σύνδεσμο:", url);
    }
  }
  useEffect(() => writeStorage(PICKS_KEY, picks), [picks]);

  // «Είμαι εγώ»: συνδέει το όνομα με αυτή τη συσκευή με τον 4ψήφιο κωδικό
  async function claimName() {
    const n = name.trim();
    const pin = pinInput.trim();
    if (!/^\d{4}$/.test(pin)) {
      setClaimError("Ο κωδικός έχει 4 ψηφία.");
      return;
    }
    setClaiming(true);
    setClaimError("");
    try {
      const r = await fetch("/api/scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "claim", name: n, token: deviceToken(), pin }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || "Δεν έγινε. Δοκίμασε ξανά.");
      setPins((p) => ({ ...p, [normName(n)]: pin }));
      setNameStatus("mine");
      setPinInput("");
    } catch (e) {
      setClaimError(e.message);
    } finally {
      setClaiming(false);
    }
  }
  useEffect(() => writeStorage(SOUND_KEY, soundOn), [soundOn]);
  useEffect(() => writeStorage(TAB_KEY, tab), [tab]);
  useEffect(() => writeStorage(TIME_KEY, timeMode), [timeMode]);

  // ---------- Πλοήγηση ----------

  // Πήγαινε σε μια οθόνη (νέα εγγραφή στο ιστορικό, ή αντικατάσταση)
  const go = useCallback((target, { replace = false } = {}) => {
    const from = hashOf(routeRef.current);
    const state = { pal: true, prev: replace ? (window.history.state || {}).prev : from };
    try {
      if (replace) window.history.replaceState(state, "", hashOf(target));
      else window.history.pushState(state, "", hashOf(target));
    } catch {
      window.location.hash = hashOf(target);
    }
    setRoute(target);
    window.scrollTo(0, 0);
  }, []);

  // Ζητά να πάει κάπου — αν το κουίζ έχει πρόοδο, ρωτάει πρώτα
  const requestGo = useCallback(
    (target, options) => {
      if (inProgressRef.current && !sameRoute(target, routeRef.current)) {
        setLeaveTarget({ target, options });
        return;
      }
      go(target, options);
    },
    [go]
  );

  // Ένα επίπεδο πάνω. Αν ήρθαμε από εκεί, γυρνάμε στο ιστορικό (σαν το «πίσω» του κινητού).
  function up() {
    const target = parentOf(route);
    const prev = (window.history.state || {}).prev;
    if (prev === hashOf(target)) {
      if (inProgressRef.current) {
        setLeaveTarget({ target, options: { back: true } });
        return;
      }
      window.history.back();
      return;
    }
    requestGo(target, { replace: true });
  }

  function goHome() {
    requestGo({ screen: "home" });
  }

  // Κουμπί «πίσω» του browser / κινητού
  useEffect(() => {
    function onPop() {
      const target = parseHash(window.location.hash);
      if (inProgressRef.current && !sameRoute(target, routeRef.current)) {
        // ξαναβάζουμε το κουίζ στη διεύθυνση και ρωτάμε
        const here = routeRef.current;
        try {
          window.history.pushState({ pal: true, prev: hashOf(target) }, "", hashOf(here));
        } catch {
          /* δεν πειράζει */
        }
        setLeaveTarget({ target, options: { replace: true } });
        return;
      }
      setRoute(target);
      window.scrollTo(0, 0);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function confirmLeave() {
    const { target, options = {} } = leaveTarget;
    setLeaveTarget(null);
    setQuiz(null);
    inProgressRef.current = false;
    if (options.back) window.history.back();
    else go(target, options);
  }

  // ---------- Κουίζ ----------

  async function loadQuestions(subj, m) {
    if (subj.daily) {
      // μία ερώτηση από κάθε μάθημα· αν τα μαθήματα είναι λιγότερα, ξανά από την αρχή
      const rnd = seededRandom(`${dayOf()}|${subj.grade}`);
      const pool = subj.pool
        .map((s) => ({ s, n: rnd(), chapters: s.chapters.filter((c) => !/^Έξτρα/.test(c.unit || "")) }))
        .filter((x) => x.chapters.length > 0)
        .sort((a, b) => a.n - b.n);
      const spots = Array.from({ length: DAILY_QUESTIONS }, (_, i) => {
        const { s, chapters } = pool[i % pool.length];
        return { s, c: chapters[Math.floor(rnd() * chapters.length)], n: rnd() };
      });
      return Promise.all(
        spots.map(async ({ s, c, n }) => {
          const list = await fetchJson(`/lessons/${s.id}/chapters/${c.id}.json`);
          const [q] = prepareQuestions([list[Math.floor(n * list.length)]]);
          return { ...q, from: { key: s.key, name: s.name } };
        })
      );
    }
    if (m === "mistakes") {
      const bank = mistakeBank[subj.key] || [];
      if (bank.length === 0) throw new Error("empty");
      return shuffle(bank)
        .slice(0, REVIEW_QUESTIONS)
        .map((q) => ({ question: q.question, choices: shuffle(q.choices), sos: false, why: q.why || "" }));
    }
    if (LEVELS[m]) return prepareQuestions(await fetchJson(`/lessons/${subj.id}/${m}.json`));
    const ch = chapterOf(subj, m);
    if (ch) return prepareQuestions(await fetchJson(`/lessons/${subj.id}/chapters/${ch.id}.json`));
    const sel = parseSel(m);
    if (sel) {
      const lists = await Promise.all(
        sel.ids.map((id) => fetchJson(`/lessons/${subj.id}/chapters/${id}.json`))
      );
      // ισομοιρασμένα από κάθε κεφάλαιο (μία από το καθένα με τη σειρά), ώστε να μη «χάνεται» κανένα
      const decks = lists
        .map((l) => shuffle(sel.sos ? l.filter((q) => q.sos) : l))
        .filter((l) => l.length > 0);
      const picked = [];
      for (let i = 0; picked.length < REVIEW_QUESTIONS && decks.some((d) => i < d.length); i++) {
        decks.forEach((d) => {
          if (i < d.length && picked.length < REVIEW_QUESTIONS) picked.push(d[i]);
        });
      }
      return prepareQuestions(picked);
    }
    // Επανάληψη / Διαγώνισμα: ερωτήσεις από όλη την ύλη
    const files = [
      ...subj.chapters.map((c) => `/lessons/${subj.id}/chapters/${c.id}.json`),
      ...subj.levels.map(({ level: l }) => `/lessons/${subj.id}/${l}.json`),
    ];
    const all = await Promise.all(files.map(fetchJson));
    return prepareQuestions(all.flat()).slice(0, REVIEW_QUESTIONS);
  }

  function startQuestion() {
    questionStart.current = Date.now();
    lastTick.current = 0;
    setTimeLeft(limitSeconds);
    setPicked(null);
    setLastGain(0);
  }

  // Ξεκίνα κουίζ όταν η διεύθυνση δείχνει «play» (και μετά από refresh ή link)
  const playKey = route.screen === "play" && subject ? `${route.key}/${route.mode}` : "";
  const [restart, setRestart] = useState(0);
  useEffect(() => {
    if (!playKey) {
      setQuiz(null);
      return;
    }
    const [key, m] = playKey.split("/");
    const subj = findSubject(key);
    if (!subj || !isValidMode(subj, m)) return;
    let cancelled = false;
    setQuiz(null);
    setQuizError("");
    loadQuestions(subj, m)
      .then((qs) => {
        if (cancelled) return;
        setQuiz({ key, mode: m, questions: qs, day: dayOf() });
        setCurrent(0);
        setCorrectCount(0);
        setPoints(0);
        setHistory([]);
        setFinished(false);
        setBoard(null);
        setMyRank(0);
        questionStart.current = Date.now();
        setPicked(null);
        setLastGain(0);
        window.scrollTo(0, 0);
      })
      .catch((e) =>
        !cancelled &&
        setQuizError(
          e && e.message === "empty"
            ? "Δεν έχεις λάθη σε αυτό το μάθημα. Μπράβο!"
            : "Δεν φορτώθηκαν οι ερωτήσεις. Έλεγξε τη σύνδεση και δοκίμασε ξανά."
        )
      );
    return () => {
      cancelled = true;
    };
  }, [playKey, restart]);

  // Ο χρόνος ξεκινά από την αρχή σε κάθε νέα ερώτηση
  useEffect(() => {
    if (quizReady) setTimeLeft(limitSeconds);
  }, [quizReady, current]);

  // Μετακίνησε την εστίαση στην ερώτηση (για πληκτρολόγιο και αναγνώστη οθόνης)
  useEffect(() => {
    if (quizReady && !finished && questionHeading.current) questionHeading.current.focus();
  }, [quizReady, current, finished]);

  const questions = quizReady ? quiz.questions : [];

  // Ανώνυμα αθροίσματα: πόσες φορές παίχτηκε, τελείωσε ή ακούστηκε ένα μάθημα. Ποτέ ποιος, ποτέ σκορ.
  const countSubject = (what, key) => window.Koina && window.Koina.count(`${what}:${key}`);
  useEffect(() => {
    if (quizReady && quiz.mode !== "day") countSubject("play", quiz.key);
  }, [quizReady, quiz, playKey]);
  const listening = route.screen === "listen" && subject ? `${subject.key}/${route.mode}` : "";
  useEffect(() => {
    if (listening) countSubject("listen", listening.split("/")[0]);
  }, [listening]);

  // Νέα ερώτηση ή έξοδος από το κουίζ: σταματά η φωνή
  useEffect(() => {
    readOnce.current = false;
    return () => stopSpeaking();
  }, [quiz, current, playKey, finished]);

  function toggleReading() {
    if (reading) {
      stopSpeaking();
      return;
    }
    const q = questions[current];
    const pause =
      !readOnce.current && picked === null && Number.isFinite(limitSeconds);
    const started = speak(
      [q.question, ...q.choices.map((c, i) => `${i + 1}. ${c.text}`)],
      volume,
      () => {
        setReading(false);
        if (pausedAt.current) {
          questionStart.current += Date.now() - pausedAt.current;
          pausedAt.current = 0;
        }
      }
    );
    setNoVoice(!started);
    if (!started) return;
    setReading(true);
    readOnce.current = true;
    if (pause) pausedAt.current = Date.now();
  }

  const answer = useCallback(
    (index) => {
      if (picked !== null || !questions[current]) return;
      stopSpeaking(); // συνεχίζει και ο χρόνος, πριν υπολογιστούν οι πόντοι
      setPicked(index);
      const q = questions[current];
      const isCorrect = index >= 0 && q.choices[index].correct;
      setHistory((h) => [
        ...h,
        {
          question: q.question,
          chosen: index >= 0 ? q.choices[index].text : null,
          correct: q.choices.find((c) => c.correct).text,
          why: q.why,
          ok: isCorrect,
        },
      ]);
      // «Τα λάθη μου»: το λάθος μπαίνει στη λίστα, η σωστή απάντηση το βγάζει
      if (subject) {
        const bankKey = q.from ? q.from.key : subject.key; // στην πρόκληση, στο μάθημα της ερώτησης
        setMistakeBank((bank) => {
          const list = (bank[bankKey] || []).filter((x) => x.question !== q.question);
          if (!isCorrect) {
            list.unshift({
              question: q.question,
              choices: q.choices.map((c) => ({ text: c.text, correct: c.correct })),
              why: q.why || "",
            });
          }
          return { ...bank, [bankKey]: list.slice(0, MAX_MISTAKES) };
        });
      }
      let run = 0;
      if (isCorrect) {
        run = 1;
        for (let i = history.length - 1; i >= 0 && history[i].ok; i--) run++;
      }
      if (isCorrect) {
        const elapsed = (Date.now() - questionStart.current) / 1000;
        const left = Math.max(0, baseSeconds - elapsed);
        const gain = BASE_POINTS + Math.round((SPEED_POINTS * left) / baseSeconds);
        setCorrectCount((c) => c + 1);
        setPoints((p) => p + gain);
        setLastGain(gain);
        const milestone = run === 3 || (run >= 5 && run % 5 === 0);
        playSound(milestone ? "streak" : "correct", subject && subject.sound, soundOn);
      } else {
        setLastGain(0);
        playSound("wrong", subject && subject.sound, soundOn);
      }
      setTimeout(() => nextButton.current && nextButton.current.focus(), 0);
    },
    [picked, questions, current, soundOn, baseSeconds, subject, history]
  );

  // Χρονόμετρο ερώτησης (δεν τρέχει με «Χωρίς όριο»)
  useEffect(() => {
    if (!quizReady || finished || picked !== null || !Number.isFinite(limitSeconds)) return;
    const id = setInterval(() => {
      if (pausedAt.current) return;
      const elapsed = (Date.now() - questionStart.current) / 1000;
      const left = Math.max(0, limitSeconds - elapsed);
      setTimeLeft(left);
      const sec = Math.ceil(left);
      if (sec <= 5 && sec >= 1 && sec !== lastTick.current) {
        lastTick.current = sec;
        playSound("tick", subject && subject.sound, soundOn);
      }
      if (left <= 0) answer(-1);
    }, 100);
    return () => clearInterval(id);
  }, [quizReady, finished, picked, current, answer, limitSeconds, subject, soundOn]);

  function next() {
    if (current + 1 < questions.length) {
      setCurrent(current + 1);
      startQuestion();
      return;
    }
    finishQuiz();
  }

  function finishDaily() {
    // Το σερί μετρά μία φορά τη μέρα. Δεν στέλνεται τίποτα στον server.
    if (!daily || daily.last !== quiz.day) {
      const streak = daily && daily.last === dayOf(-1, quiz.day) ? daily.streak + 1 : 1;
      const updated = {
        last: quiz.day,
        streak,
        max: Math.max(streak, (daily && daily.max) || 0),
        correct: correctCount,
        total: questions.length,
      };
      setDaily(updated);
      writeStorage(DAILY_KEY, updated);
    }
    setFinished(true);
    setBoard(null);
    setBoardError("");
    setNewPin("");
    setMyRank(0);
    playSound("finish", subject.sound, soundOn);
    window.scrollTo(0, 0);
  }

  function finishQuiz() {
    if (route.mode === "day") {
      finishDaily();
      return;
    }
    const key = boardKey(subject, route.mode);
    if (best[key] === undefined || points > best[key]) {
      const updated = { ...best, [key]: points };
      setBest(updated);
      writeStorage(BEST_KEY, updated);
    }
    const percent = Math.round((correctCount / questions.length) * 100);
    if (route.mode !== "mistakes" && (progress[key] === undefined || percent > progress[key])) {
      const updatedProgress = { ...progress, [key]: percent };
      setProgress(updatedProgress);
      writeStorage(PROGRESS_KEY, updatedProgress);
    }
    setFinished(true);
    countSubject("done", subject.key);
    playSound("finish", subject.sound, soundOn);
    window.scrollTo(0, 0);

    // Επιλεγμένα κεφάλαια: δεν υπάρχει κοινή κατάταξη (κάθε παιδί διαλέγει άλλα κεφάλαια)
    if (parseSel(route.mode) || route.mode === "mistakes") {
      setBoard(null);
      setBoardLoading(false);
      setBoardError("");
      setNewPin("");
      return;
    }

    setBoardLoading(true);
    setBoardError("");
    const player = nameBlocked || name.trim() === TEST_NAME ? "" : name.trim();
    setNewPin("");
    const request = player
      ? fetch("/api/scores", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            key,
            name: player,
            token: deviceToken(),
            points,
            correct: correctCount,
            total: questions.length,
          }),
        }).then(async (r) => {
          if (r.status === 400) {
            const data = await r.json().catch(() => ({}));
            if (data.code === "name") {
              setNameBlocked(true);
              setNameError(data.error);
              setBoardError(data.error);
              return fetchBoard(key);
            }
          }
          if (r.status === 409) {
            const data = await r.json().catch(() => ({}));
            setNameStatus("taken");
            setBoardError(data.error || "Αυτό το όνομα το έχει ήδη άλλος παίκτης.");
            return fetchBoard(key);
          }
          if (!r.ok) throw new Error();
          const data = await r.json();
          setMyRank(data.rank || 0);
          setNameStatus("mine");
          if (data.pin) {
            setPins((p) => ({ ...p, [normName(player)]: data.pin }));
            setNewPin(data.pin);
          }
          return data.scores || [];
        })
      : fetchBoard(key);

    request
      .then(setBoard)
      .catch(() => setBoardError("Η κατάταξη δεν είναι διαθέσιμη αυτή τη στιγμή."))
      .finally(() => setBoardLoading(false));
  }

  function playAgain() {
    if (quizReady && !finished) return;
    setRestart((n) => n + 1);
  }

  // Κατάταξη: φόρτωσε όταν η διεύθυνση δείχνει «board»
  const boardRouteKey = route.screen === "board" && subject ? `${route.key}-${route.mode}` : "";
  useEffect(() => {
    if (!boardRouteKey) return;
    setBoard(null);
    setMyRank(0);
    setBoardLoading(true);
    setBoardError("");
    let cancelled = false;
    fetchBoard(boardRouteKey)
      .then((b) => !cancelled && setBoard(b))
      .catch(() => !cancelled && setBoardError("Η κατάταξη δεν είναι διαθέσιμη αυτή τη στιγμή."))
      .finally(() => !cancelled && setBoardLoading(false));
    return () => {
      cancelled = true;
    };
  }, [boardRouteKey]);

  function bestText(subj, m) {
    const b = best[boardKey(subj, m)];
    return b !== undefined ? ` · ρεκόρ ${b} π.` : "";
  }

  // ---------- Οθόνες ----------

  const header = (
    <header className="top">
      <button className="logo" onClick={goHome}>
        <Icon>🎮</Icon> Play and Learn
      </button>
      <span className="top-actions">
      <button
        className="icon-btn text-size-btn"
        onClick={() => setTextSize((textSize + 1) % TEXT_SIZES.length)}
        aria-label={`Μέγεθος γραμμάτων: ${TEXT_SIZES[textSize].label}. Πάτα για αλλαγή.`}
        title={TEXT_SIZES[textSize].label}
      >
        Α{"+".repeat(textSize) || "α"}
      </button>
      <button
        className="icon-btn"
        onClick={() => {
          if (soundOn) stopSpeaking();
          setSoundOn(!soundOn);
        }}
        aria-pressed={soundOn}
        aria-label="Ήχος"
        title={soundOn ? "Σίγαση ήχου" : "Ενεργοποίηση ήχου"}
      >
        <Icon>{soundOn ? "🔊" : "🔇"}</Icon>
      </button>
      </span>
    </header>
  );

  const dialog = (
    <LeaveDialog
      open={Boolean(leaveTarget)}
      isExam={isExam}
      onStay={() => setLeaveTarget(null)}
      onLeave={confirmLeave}
    />
  );

  function page(children) {
    return (
      <div className="page">
        <div className="sig-slot" dangerouslySetInnerHTML={{ __html: SIG_HTML }} />
        {header}
        <main>{children}</main>
        {dialog}
      </div>
    );
  }

  if (loadError && !groups) {
    return page(
      <>
        <h1>Κάτι πήγε στραβά</h1>
        <p className="error" role="alert">
          {loadError}
        </p>
        <button className="primary" onClick={() => window.location.reload()}>
          Δοκίμασε ξανά
        </button>
      </>
    );
  }

  if (!groups) {
    return page(<p className="muted">Φόρτωση…</p>);
  }

  // Όλα τα σκορ του παίκτη (από τον διακομιστή, με το όνομά του)
  if (route.screen === "scores") {
    const subjects = groups.flatMap((g) => g.subjects.map((s) => ({ s, g })));
    const found = (myScores || [])
      .map((x) => {
        const i = x.key.indexOf("-");
        const hit = subjects.find(({ s }) => s.key === x.key.slice(0, i));
        const m = x.key.slice(i + 1);
        if (!hit || !isValidMode(hit.s, m)) return null;
        return { ...x, m, s: hit.s, g: hit.g, pct: Math.round((x.correct / x.total) * 100) };
      })
      .filter(Boolean);
    const rows = groups
      .map((g) => ({
        title: g.title,
        icon: g.icon,
        subjects: g.subjects
          .map((s) => ({
            s,
            items: modesOf(s)
              .map((m) => found.find((x) => x.s === s && x.m === m))
              .filter(Boolean),
          }))
          .filter((x) => x.items.length > 0),
      }))
      .filter((g) => g.subjects.length > 0);
    const totalPts = found.reduce((n, x) => n + x.best, 0);
    const totalStars = found.reduce((n, x) => n + starsOf(x.pct), 0);
    const perfect = found.filter((x) => x.pct === 100).length;
    const player = name.trim();
    return page(
      <>
        <button className="link back-link" onClick={up}>
          ← Αρχική
        </button>
        <h1>🏆 Τα σκορ μου{player ? ` — ${player}` : ""}</h1>
        {!player || player === TEST_NAME ? (
          <p className="muted">
            Γράψε το όνομά σου στην αρχική. Τα σκορ σου κρατιούνται με το όνομά σου και τα βλέπεις
            από όποια συσκευή κι αν παίξεις (σε άλλη συσκευή γράφεις και τον 4ψήφιο κωδικό σου).
          </p>
        ) : myScoresLoading || (!myScores && !myScoresError) ? (
          <p className="muted">Φόρτωση…</p>
        ) : myScoresError ? (
          <p className="muted" role="alert">
            {myScoresError}
          </p>
        ) : found.length === 0 ? (
          <p className="muted">Δεν υπάρχει ακόμα κανένα σκορ με αυτό το όνομα. Διάλεξε ένα μάθημα και ξεκίνα!</p>
        ) : (
          <>
            <div className="score-summary">
              <div>
                <b>{totalPts}</b>
                <small>πόντοι (σύνολο ρεκόρ)</small>
              </div>
              <div>
                <b>{found.length}</b>
                <small>κεφάλαια/τεστ</small>
              </div>
              <div>
                <b>{perfect}</b>
                <small>με 100%</small>
              </div>
              <div>
                <b>{totalStars} ★</b>
                <small>αστέρια</small>
              </div>
            </div>
            <p className="muted">
              Τα σκορ σου είναι αποθηκευμένα με το όνομά σου, όχι στη συσκευή. (Τα τεστ με επιλεγμένα
              κεφάλαια και «Τα λάθη μου» δεν μετράνε εδώ.)
            </p>
            {rows.map((g) => (
              <section key={g.title} className="scores-grade">
                <h2 className="unit-title">
                  <Icon>{g.icon}</Icon> {g.title}
                </h2>
                {g.subjects.map(({ s, items }) => (
                  <div key={s.key} className="panel scores-subject">
                    <button className="scores-subject-title" onClick={() => go({ screen: "subject", key: s.key })}>
                      <span aria-hidden="true">{iconOf(s)}</span> {s.name} ›
                    </button>
                    <table className="scores-table">
                      <thead>
                        <tr>
                          <th scope="col">Κεφάλαιο / τεστ</th>
                          <th scope="col">Ρεκόρ</th>
                          <th scope="col">Σωστά</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((x) => (
                          <tr key={x.m}>
                            <td>
                              {modeEmoji(x.m)} {modeLabel(s, x.m)}
                              <br />
                              <small className="muted">
                                ρεκόρ στις {new Date(x.time).toLocaleDateString("el-GR")}
                              </small>
                            </td>
                            <td>{x.best} π.</td>
                            <td>
                              {x.correct}/{x.total} <Stars percent={x.pct} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </section>
            ))}
          </>
        )}
      </>
    );
  }

  // Κρυφή σελίδα διαχείρισης
  if (route.screen === "admin") {
    const describeKey = (k) => {
      const [base, m] = String(k).split("-");
      const s = groups.flatMap((g) => g.subjects).find((x) => x.key === base);
      if (!s) return `παλιό σκορ (${k})`;
      return `${s.grade} · ${s.name} · ${isValidMode(s, m) ? modeLabel(s, m) : m}`;
    };
    return page(<AdminPage describeKey={describeKey} onBack={() => go({ screen: "home" })} />);
  }

  // Λάθος ή παλιό link
  if (route.screen !== "home" && (!subject || (route.mode && !isValidMode(subject, route.mode)))) {
    return page(
      <>
        <h1>Δεν βρέθηκε</h1>
        <p className="muted">
          Αυτό το μάθημα ή κεφάλαιο δεν υπάρχει (ίσως άλλαξε η εφαρμογή). Διάλεξε από την αρχή.
        </p>
        <button className="primary" onClick={() => go({ screen: "home" }, { replace: true })}>
          Στην αρχική
        </button>
      </>
    );
  }

  // Κατάταξη
  // Άκου το μάθημα
  if (route.screen === "listen") {
    const withAudio = subject.chapters.filter((c) => c.audio);
    const at = withAudio.findIndex((c) => `c${c.id}` === route.mode);
    if (at === -1) {
      return page(
        <>
          <h1>Δεν υπάρχει μάθημα για ακρόαση σε αυτό το κεφάλαιο</h1>
          <button className="primary" onClick={up}>
            ← {subject.name}
          </button>
        </>
      );
    }
    const following = withAudio[at + 1];
    return page(
      <LessonPage
        key={route.mode}
        url={`/lessons/${subject.id}/audio/${withAudio[at].id}.json`}
        subjectName={subject.name}
        chapter={withAudio[at]}
        nextChapter={following}
        volume={volume}
        onBack={up}
        onQuiz={() => go({ screen: "play", key: subject.key, mode: route.mode })}
        onNext={() => go({ screen: "listen", key: subject.key, mode: `c${following.id}` })}
      />
    );
  }

  if (route.screen === "board") {
    const s = subject;
    const m = route.mode;
    return page(
      <>
        <button className="link back-link" onClick={up}>
          ← {s.name}
        </button>
        <h1>
          <Icon>🏆</Icon> Κατάταξη · {s.name}
        </h1>
        <p className="muted grade-line">{s.grade}</p>
        <label className="select-label" htmlFor="board-mode">
          Κατάταξη για:
        </label>
        <select
          id="board-mode"
          className="select"
          value={m}
          onChange={(e) => go({ screen: "board", key: s.key, mode: e.target.value }, { replace: true })}
        >
          {modesOf(s).map((x) => (
            <option key={x} value={x}>
              {modeLabel(s, x)}
            </option>
          ))}
        </select>
        <div className="panel">
          <Leaderboard scores={board} loading={boardLoading} error={boardError} />
        </div>
        <div className="actions">
          <button className="primary" onClick={() => go({ screen: "play", key: s.key, mode: m })}>
            Παίξε αυτό
          </button>
          <button className="secondary" onClick={up}>
            Πίσω
          </button>
        </div>
      </>
    );
  }

  // Κουίζ: φόρτωση ή σφάλμα
  if (route.screen === "play" && !quizReady) {
    return page(
      <>
        <button className="link back-link" onClick={up}>
          ← {subject.name}
        </button>
        <h1>{modeLabel(subject, route.mode)}</h1>
        {quizError ? (
          <>
            <p className="error" role="alert">
              {quizError}
            </p>
            <div className="actions">
              <button className="primary" onClick={() => setRestart((n) => n + 1)}>
                Δοκίμασε ξανά
              </button>
              <button className="secondary" onClick={up}>
                Πίσω
              </button>
            </div>
          </>
        ) : (
          <p className="muted" role="status">
            Φόρτωση ερωτήσεων…
          </p>
        )}
      </>
    );
  }

  // Τέλος κουίζ
  if (route.screen === "play" && finished) {
    const percent = Math.round((correctCount / questions.length) * 100);
    const message =
      percent === 100
        ? "Τέλειο!"
        : percent >= 80
        ? "Μπράβο!"
        : percent >= 50
        ? "Καλή προσπάθεια!"
        : "Συνέχισε την επανάληψη!";
    const mistakes = history.filter((h) => !h.ok);
    const isDaily = route.mode === "day";
    const noBoard = Boolean(routeSel) || route.mode === "mistakes" || isDaily;
    const bankCount = (mistakeBank[subject.key] || []).length;
    const ch = chapterOf(subject, route.mode);
    const nextChapter = ch ? subject.chapters[subject.chapters.indexOf(ch) + 1] : null;
    return page(
      <>
        <div className="result">
          <h1>{message}</h1>
          {isExam ? (
            <>
              <div className="big">Βαθμός {gradeOf20(correctCount, questions.length)}/20</div>
              <p className="muted">
                {correctCount}/{questions.length} σωστές · {points} πόντοι
              </p>
            </>
          ) : (
            <>
              <div className="big">{points} πόντοι</div>
              <p className="muted">
                {correctCount}/{questions.length} σωστές ({percent}%)
              </p>
            </>
          )}
          <p className="muted">
            {subject.name} · {modeLabel(subject, route.mode)} · {subject.grade}
          </p>
          {myRank > 0 && <p className="rank">Είσαι στη θέση #{myRank} της κατάταξης!</p>}
          {newPin && (
            <p className="pin-note" role="status">
              🔑 Το όνομα «{name.trim()}» είναι πλέον δικό σου. Ο κωδικός σου είναι{" "}
              <b>{newPin}</b> — κράτα τον, για να παίζεις με το ίδιο όνομα και από άλλη συσκευή.
            </p>
          )}
          {isDaily && (
            <p className="rank">
              <Icon>🔥</Icon> Σερί: {daysText(streakNow(daily))}. Έλα και αύριο!
            </p>
          )}
          {route.mode !== "mistakes" && percent >= 50 && (
            <p className="rank">
              <Stars percent={percent} />
            </p>
          )}
          {noBoard && !isDaily && (
            <p className="muted">
              {route.mode === "mistakes"
                ? "Η επανάληψη λαθών δεν μπαίνει στην κατάταξη. Όσα απάντησες σωστά βγήκαν από τη λίστα."
                : "Με επιλεγμένα κεφάλαια το σκορ δεν μπαίνει στην κατάταξη."}
            </p>
          )}
          {!noBoard && !name.trim() && (
            <p className="muted">Γράψε όνομα στην αρχική για να μπαίνεις στην κατάταξη.</p>
          )}
          {name.trim() === TEST_NAME && !isDaily && (
            <p className="muted">Λειτουργία δοκιμής (όνομα {TEST_NAME}): το σκορ δεν μπήκε στην κατάταξη.</p>
          )}
          {name.trim() && nameBlocked && !isDaily && (
            <p className="error" role="alert">
              Το σκορ δεν μπήκε στην κατάταξη, γιατί το όνομα δεν επιτρέπεται. Άλλαξέ το στην αρχική.
            </p>
          )}
          <div className="actions">
            {nextChapter && (
              <button
                className="primary"
                onClick={() =>
                  go({ screen: "play", key: subject.key, mode: `c${nextChapter.id}` }, { replace: true })
                }
              >
                Επόμενο κεφάλαιο →
              </button>
            )}
            <button className={nextChapter ? "secondary" : "primary"} onClick={playAgain}>
              Ξανά
            </button>
            {bankCount > 0 && route.mode !== "mistakes" && (
              <button
                className="secondary"
                onClick={() => go({ screen: "play", key: subject.key, mode: "mistakes" }, { replace: true })}
              >
                🔁 Τα λάθη μου ({bankCount})
              </button>
            )}
            <button className="secondary" onClick={up}>
              {isDaily ? "Πίσω στην αρχική" : "Πίσω στο μάθημα"}
            </button>
          </div>
        </div>

        <h2 className="board-title">
          {mistakes.length === 0
            ? "Καμία λάθος απάντηση!"
            : `Επανάληψη: τα λάθη σου (${mistakes.length})`}
        </h2>
        {mistakes.length > 0 && (
          <div className="panel review">
            {mistakes.map((m, i) => (
              <div className="review-item" key={i}>
                <div className="review-q">{m.question}</div>
                <div className="review-wrong">
                  <Icon>❌</Icon> <span className="sr-only">Η απάντησή σου:</span>{" "}
                  {m.chosen === null ? "Δεν απάντησες (τέλος χρόνου)" : m.chosen}
                </div>
                <div className="review-right">
                  <Icon>✅</Icon> <span className="sr-only">Σωστή απάντηση:</span> {m.correct}
                </div>
                {m.why && <div className="review-why">💡 {m.why}</div>}
              </div>
            ))}
          </div>
        )}

        {!noBoard && (
          <>
            <h2 className="board-title">Κατάταξη — top 10</h2>
            <div className="panel">
              <Leaderboard scores={board} loading={boardLoading} error={boardError} highlight={myRank} />
            </div>
          </>
        )}
      </>
    );
  }

  // Ερώτηση
  if (route.screen === "play") {
    const q = questions[current];
    const progress = ((current + (picked !== null ? 1 : 0)) / questions.length) * 100;
    const timed = Number.isFinite(limitSeconds);
    const timePercent = timed ? (timeLeft / limitSeconds) * 100 : 100;
    const timeClass = !timed ? "off" : timeLeft <= 5 ? "danger" : timeLeft <= 10 ? "warn" : "";
    const correctText = q.choices.find((c) => c.correct).text;
    const wrong = picked !== null && (picked === -1 || !q.choices[picked].correct);
    let streak = 0;
    for (let i = history.length - 1; i >= 0 && history[i].ok; i--) streak++;

    return page(
      <>
        <div className="quiz-info">
          <button className="link back-link" onClick={up}>
            ← {subject.daily ? "Αρχική" : subject.name}
          </button>
          <span className="nowrap">
            {current + 1}/{questions.length} · <b>{points} π.</b>
            {streak >= 2 && (
              <span className="streak" aria-label={`Σερί ${streak} σωστές`}>
                <Icon>🔥</Icon> ×{streak}
              </span>
            )}
          </span>
        </div>
        <p className="quiz-title">
          <Icon>{iconOf(q.from || subject)}</Icon>{" "}
          {q.from ? `Πρόκληση της ημέρας · ${q.from.name}` : modeLabel(subject, route.mode)}
        </p>
        <div
          className="bar"
          role="progressbar"
          aria-label="Πρόοδος"
          aria-valuemin={0}
          aria-valuemax={questions.length}
          aria-valuenow={current + (picked !== null ? 1 : 0)}
        >
          <div className="bar-fill" style={{ width: `${progress}%` }} />
        </div>

        <div className={`timer ${timeClass}`}>
          <div className="timer-fill" style={{ width: `${timePercent}%` }} />
          <span>
            <Icon>⏱️</Icon> {timed ? `${Math.ceil(timeLeft)}″` : "Χωρίς όριο χρόνου"}
          </span>
        </div>

        {q.sos && (
          <span className="sos-badge" title="Ερώτηση που έχει πέσει σε εξετάσεις">
            SOS
          </span>
        )}
        <h1 className="question" key={current} ref={questionHeading} tabIndex={-1}>
          {q.question}
        </h1>
        {canSpeak && (
          <div className="read-row">
            <button className="secondary" onClick={toggleReading} aria-pressed={reading}>
              <Icon>{reading ? "⏹️" : "🗣️"}</Icon> {reading ? "Σταμάτα" : "Άκουσέ το"}
            </button>
            {noVoice && (
              <p className="muted" role="status">
                Αυτή η συσκευή δεν έχει ελληνική φωνή.
              </p>
            )}
          </div>
        )}

        <div className="choices">
          {q.choices.map((c, i) => {
            let cls = "choice";
            if (picked !== null) {
              if (c.correct) cls += " correct";
              else if (i === picked) cls += " wrong";
              else cls += " faded";
            }
            return (
              <button
                key={i}
                className={cls}
                onClick={() => answer(i)}
                aria-disabled={picked !== null}
              >
                {picked !== null && c.correct && <span className="sr-only">Σωστή απάντηση: </span>}
                {picked !== null && i === picked && !c.correct && (
                  <span className="sr-only">Η απάντησή σου, λάθος: </span>
                )}
                {c.text}
              </button>
            );
          })}
        </div>

        <div className="feedback">
          <span role="status" aria-live="polite" className="feedback-text">
            {picked === null
              ? ""
              : picked === -1
              ? "Τέλος χρόνου!"
              : wrong
              ? "Λάθος"
              : `Σωστό! +${lastGain}`}
            {wrong && <span className="sr-only">. Η σωστή απάντηση είναι: {correctText}</span>}
          </span>
          {picked !== null && (
            <button className="primary" onClick={next} ref={nextButton}>
              {current + 1 < questions.length ? "Επόμενη →" : "Αποτέλεσμα"}
            </button>
          )}
        </div>

        {picked !== null && q.why && (
          <p className="why" role="note">
            💡 <b>Γιατί;</b> {q.why}
          </p>
        )}

        <ReportButton
          key={`report-${current}`}
          subject={q.from ? q.from.name : subject.name}
          mode={q.from ? `${subject.grade} · Πρόκληση` : modeLabel(subject, route.mode)}
          question={q.question}
          correct={correctText}
          token={deviceToken()}
        />
      </>
    );
  }

  // Οθόνη μαθήματος: κεφάλαια + επανάληψη όλης της ύλης
  if (route.screen === "subject") {
    const s = subject;
    const review = s.reviewMode;
    // ομαδοποίηση κεφαλαίων ανά ενότητα (αν το meta.json ορίζει «unit»)
    const units = [];
    s.chapters.forEach((c) => {
      const last = units[units.length - 1];
      if (last && last.unit === (c.unit || "")) last.items.push(c);
      else units.push({ unit: c.unit || "", items: [c] });
    });
    const play = (m) => go({ screen: "play", key: s.key, mode: m });
    const prog = (c) => progress[boardKey(s, `c${c.id}`)];
    const doneCount = s.chapters.filter((c) => prog(c) !== undefined).length;
    const nextUp = s.chapters.find((c) => starsOf(prog(c)) < 1);
    const myMistakes = (mistakeBank[s.key] || []).length;
    return page(
      <>
        <button className="link back-link" onClick={up}>
          ← Όλα τα μαθήματα
        </button>
        <h1>
          <Icon>{iconOf(s)}</Icon> {s.name}
        </h1>
        <p className="muted grade-line">
          {s.grade} · {s.total} ερωτήσεις
          {s.chapters.length > 0 && ` · παιγμένα κεφάλαια ${doneCount}/${s.chapters.length}`}
        </p>

        {s.chapters.length > 0 && doneCount > 0 && nextUp && (
          <button className="secondary continue-btn" onClick={() => play(`c${nextUp.id}`)}>
            ▶ Συνέχισε: Κεφ. {nextUp.num} · {nextUp.title}
          </button>
        )}
        {myMistakes > 0 && (
          <button className="secondary continue-btn" onClick={() => play("mistakes")}>
            🔁 Τα λάθη μου ({myMistakes}) — παίξ' τα ξανά
          </button>
        )}

        <button className="review-btn" onClick={() => play(review)}>
          <span className="review-btn-title">
            <Icon>{modeEmoji(review)}</Icon> {modeLabel(s, review)}
          </span>
          <small>
            {REVIEW_QUESTIONS} τυχαίες ερωτήσεις από όλη την ύλη
            {review === "exam" ? `, ${SECONDS_PER_EXAM_QUESTION}″ η καθεμία, με βαθμό στα 20` : ""}
            {bestText(s, review)}
          </small>
        </button>

        {s.chapters.length > 1 && (() => {
          const chosen = (picks[s.key] || []).filter((id) => s.chapters.some((c) => c.id === id));
          const toggle = (id) =>
            setPicks((p) => {
              const cur = (p[s.key] || []).filter((x) => x !== id);
              return { ...p, [s.key]: cur.length === (p[s.key] || []).length ? [...cur, id] : cur };
            });
          const setAll = (ids) => setPicks((p) => ({ ...p, [s.key]: ids }));
          const sosCount = s.chapters
            .filter((c) => chosen.includes(c.id))
            .reduce((n, c) => n + (c.sos || 0), 0);
          const ordered = s.chapters.filter((c) => chosen.includes(c.id)).map((c) => c.id);
          return (
            <details className="panel pick-panel" open={chosen.length > 0}>
              <summary>
                <Icon>🎯</Icon> {review === "exam" ? "Διαγώνισμα" : "Επανάληψη"} μόνο από τα κεφάλαια
                που θέλεις
              </summary>
              <p className="muted">
                Διάλεξε τα κεφάλαια που έχετε διδαχτεί (ή όσα θα γράψεις). Οι ερωτήσεις μοιράζονται
                ισόποσα ανάμεσά τους.
              </p>
              <div className="pick-tools">
                <button className="link" onClick={() => setAll(s.chapters.map((c) => c.id))}>
                  Όλα
                </button>
                <button className="link" onClick={() => setAll([])}>
                  Κανένα
                </button>
              </div>
              {units.map((u, ui) => (
                <fieldset key={ui} className="pick-unit">
                  {u.unit && <legend>{u.unit}</legend>}
                  {u.items.map((c) => (
                    <label key={c.id} className="pick-item">
                      <input
                        type="checkbox"
                        checked={chosen.includes(c.id)}
                        onChange={() => toggle(c.id)}
                      />
                      <span>
                        <b>{c.num}.</b> {c.title}
                        {c.sos > 0 && <span className="sos-mini">SOS {c.sos}</span>}
                      </span>
                    </label>
                  ))}
                </fieldset>
              ))}
              {sosCount > 0 && (
                <label className="pick-item">
                  <input type="checkbox" checked={sosOnly} onChange={(e) => setSosOnly(e.target.checked)} />
                  <span>Μόνο ερωτήσεις SOS ({sosCount})</span>
                </label>
              )}
              <button
                className="primary"
                disabled={chosen.length === 0}
                onClick={() => play(selMode(review, ordered, sosOnly && sosCount > 0))}
              >
                {chosen.length === 0
                  ? "Διάλεξε τουλάχιστον ένα κεφάλαιο"
                  : `Ξεκίνα (${chosen.length} ${chosen.length === 1 ? "κεφάλαιο" : "κεφάλαια"})`}
              </button>
            </details>
          );
        })()}

        {units.map((u, ui) => (
          <section key={ui} aria-label={u.unit || "Κεφάλαια"}>
            {u.unit && <h2 className="unit-title">{u.unit}</h2>}
            {!u.unit && ui === 0 && <h2 className="unit-title">Κεφάλαια</h2>}
            <div className="chapters">
              {u.items.map((c) => (
                <div key={c.id} className={c.audio ? "chapter-row" : undefined}>
                <button className="chapter" onClick={() => play(`c${c.id}`)}>
                  <span className="chapter-num" aria-hidden="true">
                    {c.num}
                  </span>
                  <span className="chapter-text">
                    <span>
                      <span className="sr-only">Κεφάλαιο {c.num}: </span>
                      {c.title}
                    </span>
                    <small>
                      {c.count} ερωτ.{bestText(s, `c${c.id}`)} <Stars percent={prog(c)} />
                    </small>
                  </span>
                </button>
                  {c.audio && (
                    <button
                      className="secondary listen-btn"
                      onClick={() => go({ screen: "listen", key: s.key, mode: `c${c.id}` })}
                      aria-label={`Άκου το μάθημα: ${c.title}`}
                    >
                      <Icon>🎧</Icon> Άκου
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        ))}

        {s.levels.length > 0 && (
          <section aria-label="Ερωτήσεις ανά δυσκολία">
            <h2 className="unit-title">
              {s.chapters.length > 0 ? "Γενικές ερωτήσεις" : "Ερωτήσεις ανά δυσκολία"}
            </h2>
            <div className="levels">
              {s.levels.map(({ level: lv, count }) => (
                <button key={lv} className={`level ${lv}`} onClick={() => play(lv)}>
                  <span>
                    <Icon>{LEVELS[lv].emoji}</Icon> {LEVELS[lv].label}
                  </span>
                  <small>
                    {count} ερωτ.{bestText(s, lv)}
                  </small>
                </button>
              ))}
            </div>
          </section>
        )}

        <div className="actions">
          <button className="secondary" onClick={() => go({ screen: "board", key: s.key, mode: review })}>
            <Icon>🏆</Icon> Κατάταξη
          </button>
          <button className="secondary" onClick={up}>
            Πίσω
          </button>
        </div>
      </>
    );
  }

  // Αρχική
  const activeTab = Math.min(Math.max(0, Number(tab) || 0), groups.length - 1);
  const group = groups[activeTab];
  // Το «Δες το» ανοίγει μάθημα της τάξης του παιδιού που έχει ακρόαση (πρώτα Ιστορία)
  const heard = group.subjects.filter((s) => s.chapters.some((c) => c.audio));
  const newsSubject = heard.find((s) => s.name === "Ιστορία") || heard[0];
  const streak = streakNow(daily);
  const dailyDone = Boolean(daily && daily.last === dayOf());
  const themeNow = window.Koina && window.Koina.theme.list("el").find((t) => t.key === theme);
  const themeName = themeNow ? `Θέμα: ${themeNow.name}` : "";
  const onAndroid = /Android/i.test(navigator.userAgent);
  return page(
    <>
      <h1 className="sr-only">Play and Learn — κουίζ για μαθητές</h1>
      {inApp && (
        <div className="panel inapp" role="region" aria-label="Άνοιγμα στον κανονικό browser">
          <p>
            <b>Άνοιξε το Play and Learn στο {onAndroid ? "Chrome" : "Safari"}.</b> Εδώ μέσα τα αστεράκια σου
            μπορεί να χαθούν.
            {!onAndroid && " Αντίγραψε τον σύνδεσμο και κάνε επικόλληση στο Safari."}
          </p>
          <div className="home-actions">
            {onAndroid && (
              <a
                className="primary inapp-go"
                href={`intent://${window.location.host}/#Intent;scheme=https;package=com.android.chrome;end`}
              >
                Άνοιξέ το στο Chrome
              </a>
            )}
            <button className={onAndroid ? "secondary" : "primary"} onClick={copyLink}>
              {linkCopied ? "✔ Αντιγράφηκε" : "Αντιγραφή συνδέσμου"}
            </button>
            <button className="secondary" onClick={() => setInApp(false)}>
              Συνέχισε εδώ
            </button>
          </div>
        </div>
      )}
      {showNews && newsSubject && !inApp && (
        <div className="news-ban" role="region" aria-label="Νέο στην εφαρμογή">
          <span className="news-text">
            <Icon>{NEWS.icon}</Icon> {NEWS.text}
          </span>
          <button
            className="news-go"
            onClick={() => {
              closeNews();
              go({ screen: "subject", key: newsSubject.key });
            }}
          >
            Δες το
          </button>
          <button className="news-x" aria-label="Κλείσιμο" onClick={closeNews}>
            ✕
          </button>
        </div>
      )}
      <div className="panel name-panel">
        <label htmlFor="player">Το όνομά σου (για την κατάταξη)</label>
        <input
          id="player"
          value={name}
          maxLength={20}
          autoComplete="off"
          spellCheck={false}
          placeholder="π.χ. Νίκος Π."
          aria-describedby={nameError ? "player-error player-help" : "player-help"}
          aria-invalid={nameBlocked}
          onChange={(e) => {
            setName(e.target.value);
            setNameStatus("");
            setClaimError("");
            if (nameBlocked) {
              setNameBlocked(false);
              setNameError("");
            }
          }}
          onBlur={(e) => checkName(e.target.value)}
        />
        {nameError && (
          <p className="field-error" id="player-error" role="alert">
            {nameError}
          </p>
        )}
        {nameStatus === "taken" && (
          <div className="name-taken" role="alert">
            <p>
              Το όνομα «{name.trim()}» το έχει ήδη κάποιος. <b>Αν είσαι εσύ</b>, γράψε τον
              4ψήφιο κωδικό σου. Αλλιώς διάλεξε άλλο όνομα (π.χ. με το αρχικό του επωνύμου).
            </p>
            <form
              className="pin-row"
              onSubmit={(e) => {
                e.preventDefault();
                claimName();
              }}
            >
              <label className="sr-only" htmlFor="pin">
                Κωδικός ονόματος
              </label>
              <input
                id="pin"
                spellCheck={false}
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                placeholder="1234"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
              />
              <button className="primary" type="submit" disabled={claiming}>
                {claiming ? "Έλεγχος…" : "Είμαι εγώ"}
              </button>
            </form>
            {claimError && <p className="field-error">{claimError}</p>}
          </div>
        )}
        {nameStatus === "mine" && pins[normName(name)] && (
          <small className="muted">
            🔑 Ο κωδικός του ονόματός σου: <b>{pins[normName(name)]}</b> (για άλλη συσκευή)
          </small>
        )}
        <small className="muted" id="player-help">
          Αν το αφήσεις κενό, παίζεις κανονικά αλλά δεν μπαίνεις στην κατάταξη. Γράψε μόνο μικρό
          όνομα ή παρατσούκλι — φαίνεται σε όλους.
        </small>

        <div className="home-actions">
          <button className="primary" onClick={() => go({ screen: "scores" })}>
            🏆 Τα σκορ μου
          </button>
          {!isApp && !insideOtherApp() && (
            <button className="primary" aria-expanded={installHelp} onClick={installApp}>
              <Icon>📲</Icon> Βάλ’ την στο κινητό σαν εφαρμογή
            </button>
          )}
        </div>
        {installHelp && !isApp && (
          <div className="bookmark-help install-help">
            {/iPhone|iPad/.test(navigator.userAgent) ? (
              <p>
                📱 Στο iPhone/iPad (Safari): πάτα <b>Κοινοποίηση</b> (το κουτάκι με το βελάκι) και μετά{" "}
                <b>«Προσθήκη στην οθόνη Αφετηρίας»</b>.
              </p>
            ) : /Android/i.test(navigator.userAgent) ? (
              <p>
                📱 Στο κινητό (Chrome): πάτα τις <b>⋮</b> πάνω δεξιά και μετά <b>«Εγκατάσταση εφαρμογής»</b> (ή
                «Προσθήκη στην αρχική οθόνη»).
              </p>
            ) : (
              <p>
                💻 Στον υπολογιστή (Chrome ή Edge): πάτα το εικονίδιο εγκατάστασης δεξιά στη διεύθυνση, ή τα{" "}
                <b>⋮</b> και μετά <b>«Εγκατάσταση»</b>.
              </p>
            )}
            <p>
              <small className="muted">
                Αν η συσκευή σου δεν επιτρέπει εγκαταστάσεις, δεν πειράζει: το σελιδοδείκτη δουλεύει όπως πάντα.
              </small>
            </p>
          </div>
        )}
        {/* Οι ρυθμίσεις μένουν κλειστές και γράφουν τι ισχύει, για λιγότερα στην οθόνη του κινητού */}
        <details className="settings-panel">
          <summary>
            <span className="set-title">
              <Icon>⚙️</Icon> Ρυθμίσεις
            </span>
            <small className="muted">
              Ήχος {soundOn ? `${Math.round(volume * 100)}%` : "κλειστός"} · Χρόνος:{" "}
              {TIME_OPTIONS[timeMode].label.toLowerCase()}
              {themeName && ` · ${themeName}`}
            </small>
          </summary>
          <div className="volume-row">
            <label htmlFor="volume">🔊 Ένταση ήχου</label>
            <input
              id="volume"
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolumeState(v);
                if (v > 0 && !soundOn) setSoundOn(true);
              }}
              onPointerUp={() => playSound("correct", group.subjects[0] && group.subjects[0].sound, soundOn)}
            />
          </div>

          <fieldset className="time-choice">
            <legend>Χρόνος ανά ερώτηση</legend>
            <div className="segmented">
              {Object.entries(TIME_OPTIONS).map(([k, opt]) => (
                <label key={k} className={timeMode === k ? "on" : ""}>
                  <input
                    type="radio"
                    name="time"
                    value={k}
                    checked={timeMode === k}
                    onChange={() => setTimeMode(k)}
                  />
                  {opt.label}
                </label>
              ))}
            </div>
            <small className="muted">
              {timeMode === "normal"
                ? `${SECONDS_PER_QUESTION}″ ανά ερώτηση (${SECONDS_PER_EXAM_QUESTION}″ στο διαγώνισμα).`
                : timeMode === "extra"
                ? `${SECONDS_PER_QUESTION * 2}″ ανά ερώτηση (${SECONDS_PER_EXAM_QUESTION * 2}″ στο διαγώνισμα).`
                : "Χωρίς χρονόμετρο — παίρνεις όσο χρόνο χρειάζεσαι."}{" "}
              Το μπόνους ταχύτητας είναι ίδιο για όλους.
            </small>
          </fieldset>

          <div className="home-actions">
            <button
              className="secondary"
              aria-expanded={bookmarkHelp}
              onClick={() => setBookmarkHelp(!bookmarkHelp)}
            >
              ⭐ Βάλε σελιδοδείκτη
            </button>
            <button className="secondary" aria-expanded={themePanel} onClick={() => setThemePanel(!themePanel)}>
              <Icon>🎨</Icon> Θέμα
            </button>
          </div>
          {themePanel && (
            <div className="bookmark-help theme-panel">
              <div className="themes" role="group" aria-label="Θέμα">
                {window.Koina &&
                  window.Koina.theme.list("el").map((t) => (
                    <button key={t.key} className="chip" aria-pressed={theme === t.key} onClick={() => pickTheme(t.key)}>
                      <Icon>{t.icon}</Icon> {t.name}
                    </button>
                  ))}
              </div>
              {window.Koina && window.Koina.theme.hasFx(theme) && (
                <label>
                  <input type="checkbox" checked={fxOn} onChange={toggleFx} /> Κινούμενα εφέ (χιόνι, άνθη, φύλλα)
                </label>
              )}
            </div>
          )}
          {bookmarkHelp && (
            <div className="bookmark-help">
              {/Android/i.test(navigator.userAgent) ? (
                <p>📱 Στο κινητό (Chrome): πάτα τις <b>⋮</b> πάνω δεξιά και μετά το αστεράκι <b>☆</b>.</p>
              ) : /iPhone|iPad/.test(navigator.userAgent) ? (
                <p>
                  📱 Στο iPhone/iPad (Safari): πάτα <b>Κοινοποίηση</b> (το κουτάκι με το βελάκι) και μετά{" "}
                  <b>«Προσθήκη σελιδοδείκτη»</b>.
                </p>
              ) : (
                <p>
                  💻 Στον υπολογιστή: πάτα <b>{/Mac/.test(navigator.platform) ? "⌘ + D" : "Ctrl + D"}</b> ή το
                  αστεράκι <b>☆</b> δίπλα στη διεύθυνση.
                </p>
              )}
              <button className="secondary" onClick={copyLink}>
                {linkCopied ? "✔ Αντιγράφηκε" : "📋 Αντιγραφή συνδέσμου"}
              </button>
            </div>
          )}
        </details>
      </div>

      <h2 className="section-title">Διάλεξε τάξη</h2>
      <div className="tabs grade-tabs" role="group" aria-label="Τάξη">
        {groups.map((g, i) => (
          <button
            key={g.title}
            className={`tab ${i === activeTab ? "active" : ""}`}
            aria-pressed={i === activeTab}
            onClick={() => setTab(i)}
          >
            <Icon>{g.icon}</Icon> {g.title}
          </button>
        ))}
      </div>

      <button
        className={`daily ${dailyDone ? "done" : ""}`}
        onClick={() => go({ screen: "play", key: group.daily.key, mode: "day" })}
      >
        <span className="daily-icon" aria-hidden="true">
          {dailyDone ? "✅" : "🎯"}
        </span>
        <span className="daily-text">
          <b>Πρόκληση της ημέρας</b>
          <small>
            {dailyDone
              ? `Την έκανες σήμερα: ${daily.correct}/${daily.total}. Έλα και αύριο!`
              : streak > 0
              ? `Παίξε σήμερα για να κρατήσεις το σερί σου`
              : `${DAILY_QUESTIONS} ερωτήσεις από τα μαθήματα της τάξης σου`}
          </small>
        </span>
        {streak > 0 && (
          <span className="daily-streak">
            <span aria-hidden="true">🔥 {streak}</span>
            <span className="sr-only">Σερί {daysText(streak)}</span>
          </span>
        )}
      </button>

      <p className="muted rules">
        {BASE_POINTS} πόντοι για σωστή απάντηση + έως {SPEED_POINTS} μπόνους ταχύτητας
      </p>
      {group.exam && (
        <div className="exam-note">
          <b>{group.examTitle}:</b> {REVIEW_QUESTIONS} ερωτήσεις από όλη την ύλη του μαθήματος,{" "}
          {SECONDS_PER_EXAM_QUESTION}″ η καθεμία, με βαθμό στα 20 και λίστα με τα λάθη για
          επανάληψη.
        </div>
      )}

      <h2 className="unit-title">Διάλεξε μάθημα</h2>
      <div className="subjects">
        {group.subjects.map((s) => (
          <button
            className="subject"
            key={s.id}
            onClick={() => go({ screen: "subject", key: s.key })}
          >
            <span className="icon" aria-hidden="true">
              {iconOf(s)}
            </span>
            <span className="subject-text">
              <span className="subject-name">{s.name}</span>
              <small className="muted">
                {s.chapters.length > 0
                  ? `${s.chapters.length} κεφάλαια · ${s.total} ερωτήσεις`
                  : `${s.total} ερωτήσεις`}
              </small>
            </span>
            <span className="chev" aria-hidden="true">
              ›
            </span>
          </button>
        ))}
      </div>

      <div className="muted app-foot">
        {window.Koina && (
          <label>
            <input
              type="checkbox"
              checked={errorsOn}
              onChange={() => setErrorsOn(window.Koina.stats.toggle())}
            />{" "}
            Ανώνυμα στατιστικά και σφάλματα
          </label>
        )}
        <a href="/privacy.html">Απόρρητο / Privacy</a>
      </div>
    </>
  );
}

export default App;
