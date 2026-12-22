// Αντιγράφει τις ερωτήσεις από το backend/lessons στο frontend/public/lessons
// ώστε η εφαρμογή να δουλεύει ως απλό στατικό site (χωρίς server).
//
// Δομή του backend/lessons:
//   grades.json                          -> οι τάξεις, η σειρά των μαθημάτων και το θέμα ήχων ("sound": "kids" | "metal" | "arcade")
//   <Τάξη>/<Μάθημα>/meta.json            -> { "grade": "...", "chapters": [ { "id": "01", "title": "..." } ] }
//   <Τάξη>/<Μάθημα>/chapters/<id>.json   -> ερωτήσεις ενός κεφαλαίου (αν το μάθημα έχει κεφάλαια)
//   <Τάξη>/<Μάθημα>/audio/<id>.json      -> περίληψη κεφαλαίου για ακρόαση (προαιρετικό)
//   <Τάξη>/<Μάθημα>/easy.json, medium.json, hard.json
//                                        -> ερωτήσεις ανά δυσκολία (για μαθήματα χωρίς κεφάλαια)
//
// Μορφή ερώτησης: { "question": "...", "choices": ["1. ...", "2. ..."], "answer": "2" }
// προαιρετικά: "sos": true (έχει πέσει σε εξετάσεις), "why": "εξήγηση που φαίνεται μετά την απάντηση"
//
// Στο public/lessons τα μαθήματα παίρνουν αριθμούς (0, 1, 2...) για να μην υπάρχουν
// προβλήματα με ελληνικούς χαρακτήρες στις διευθύνσεις. Για την κατάταξη κάθε μάθημα
// παίρνει ένα ΣΤΑΘΕΡΟ κλειδί (από το όνομα τάξης + μαθήματος), ώστε τα σκορ να μη
// μπερδεύονται όταν προστίθενται ή αφαιρούνται μαθήματα.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const src = path.join(__dirname, "..", "..", "backend", "lessons");
const dest = path.join(__dirname, "..", "public", "lessons");
const levels = ["easy", "medium", "hard"];

const nfc = (s) => String(s).normalize("NFC");

function fail(message) {
  console.error(`✘ ${message}`);
  process.exit(1);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    fail(`Λάθος στο αρχείο ${path.relative(src, file)}: ${e.message}`);
  }
}

// Έλεγχος ότι κάθε ερώτηση έχει σωστή μορφή, ώστε ένα λάθος να φανεί στο build
function checkQuestions(list, file) {
  const where = path.relative(src, file);
  if (!Array.isArray(list) || list.length === 0) fail(`${where}: δεν έχει ερωτήσεις`);
  list.forEach((q, i) => {
    const n = Number(q.answer);
    if (!q.question || !Array.isArray(q.choices) || q.choices.length < 2) {
      fail(`${where}: η ερώτηση #${i + 1} δεν έχει κείμενο ή επιλογές`);
    }
    if (!q.choices.every((c) => typeof c === "string" && c.trim() !== "")) {
      fail(`${where}: η ερώτηση #${i + 1} έχει κενή ή μη κειμενική επιλογή`);
    }
    if (!(Number.isInteger(n) && n >= 1 && n <= q.choices.length)) {
      fail(`${where}: η ερώτηση #${i + 1} έχει λάθος σωστή απάντηση ("${q.answer}")`);
    }
    if (q.why !== undefined && (typeof q.why !== "string" || q.why.trim() === "")) {
      fail(`${where}: η ερώτηση #${i + 1} έχει κενή εξήγηση ("why")`);
    }
  });
  return list;
}

// Έλεγχος μαθήματος ακρόασης: { "sections": [{ "title", "text" }], "remember": ["..."] }
function checkAudio(lesson, file) {
  const text = (v) => typeof v === "string" && v.trim() !== "";
  const ok =
    Array.isArray(lesson.sections) &&
    lesson.sections.length > 0 &&
    lesson.sections.every((x) => text(x.title) && text(x.text)) &&
    Array.isArray(lesson.remember) &&
    lesson.remember.every(text);
  if (!ok) fail(`${path.relative(src, file)}: λάθος μορφή μαθήματος ακρόασης`);
  return lesson;
}

function stableKey(...parts) {
  return crypto.createHash("sha1").update(parts.map(nfc).join("|")).digest("hex").slice(0, 8);
}

fs.rmSync(dest, { recursive: true, force: true });
fs.mkdirSync(dest, { recursive: true });

const grades = readJson(path.join(src, "grades.json"));

let nextId = 0;
let totalQuestions = 0;
const index = grades.map((g) => {
  const gradeDir = path.join(src, g.folder);
  if (!fs.existsSync(gradeDir)) fail(`Δεν υπάρχει ο φάκελος τάξης "${g.folder}"`);
  const order = (g.order || []).map(nfc);
  const subjects = fs
    .readdirSync(gradeDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("_"))
    .map((d) => d.name)
    .sort((a, b) => {
      // πρώτα η σειρά που ορίζει το grades.json ("order"), μετά αλφαβητικά
      const ia = order.indexOf(nfc(a));
      const ib = order.indexOf(nfc(b));
      if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
      return nfc(a).localeCompare(nfc(b), "el");
    });

  const list = subjects.map((name) => {
    const id = String(nextId++);
    const subjDir = path.join(gradeDir, name);
    const out = path.join(dest, id);
    fs.mkdirSync(out, { recursive: true });

    const metaFile = path.join(subjDir, "meta.json");
    const meta = fs.existsSync(metaFile) ? readJson(metaFile) : {};

    // Κεφάλαια
    const chapters = [];
    if (Array.isArray(meta.chapters) && meta.chapters.length > 0) {
      fs.mkdirSync(path.join(out, "chapters"), { recursive: true });
      for (const ch of meta.chapters) {
        if (!/^[0-9a-z]{1,6}$/.test(ch.id)) fail(`${name}: λάθος id κεφαλαίου "${ch.id}"`);
        const file = path.join(subjDir, "chapters", `${ch.id}.json`);
        if (!fs.existsSync(file)) continue; // κεφάλαιο χωρίς ερωτήσεις ακόμα
        const questions = checkQuestions(readJson(file), file);
        fs.writeFileSync(path.join(out, "chapters", `${ch.id}.json`), JSON.stringify(questions));
        // Μάθημα με ακρόαση (προαιρετικό): audio/<id>.json
        const audioFile = path.join(subjDir, "audio", `${ch.id}.json`);
        const hasAudio = fs.existsSync(audioFile);
        if (hasAudio) {
          const lesson = checkAudio(readJson(audioFile), audioFile);
          fs.mkdirSync(path.join(out, "audio"), { recursive: true });
          fs.writeFileSync(path.join(out, "audio", `${ch.id}.json`), JSON.stringify(lesson));
        }
        chapters.push({
          id: ch.id,
          num: ch.num || String(ch.id).replace(/^0+/, ""),
          title: nfc(ch.title),
          unit: ch.unit ? nfc(ch.unit) : undefined,
          count: questions.length,
          audio: hasAudio || undefined,
          sos: questions.filter((q) => q.sos === true).length || undefined, // ερωτήσεις που έχουν πέσει σε εξετάσεις
        });
        totalQuestions += questions.length;
      }
    }

    // Δυσκολίες (για μαθήματα χωρίς κεφάλαια ακόμα)
    const available = [];
    for (const level of levels) {
      const file = path.join(subjDir, `${level}.json`);
      if (!fs.existsSync(file)) continue;
      const questions = checkQuestions(readJson(file), file);
      fs.writeFileSync(path.join(out, `${level}.json`), JSON.stringify(questions));
      available.push({ level, count: questions.length });
      totalQuestions += questions.length;
    }

    if (chapters.length === 0 && available.length === 0) fail(`${g.folder}/${name}: δεν έχει ερωτήσεις`);

    return {
      id,
      key: stableKey(g.folder, meta.keyName || name), // keyName: παλιό όνομα μαθήματος, ώστε να μη χαθούν σκορ
      name: nfc(name),
      grade: meta.grade || g.title,
      source: meta.source || undefined,
      chapters,
      levels: available,
      total:
        chapters.reduce((n, c) => n + c.count, 0) + available.reduce((n, l) => n + l.count, 0),
    };
  });

  return {
    title: g.title,
    icon: g.icon || "📘",
    exam: Boolean(g.exam),
    examTitle: g.examTitle || "Διαγώνισμα",
    sound: ["metal", "arcade"].includes(g.sound) ? g.sound : "kids", // θέμα ήχων: kids (Δημοτικό), metal (Γυμνάσιο) ή arcade (Λύκειο)
    subjects: list,
  };
});

// Τα κλειδιά κατάταξης πρέπει να είναι μοναδικά
const keys = index.flatMap((g) => g.subjects.map((s) => s.key));
if (new Set(keys).size !== keys.length) fail("Δύο μαθήματα πήραν το ίδιο κλειδί κατάταξης");

fs.writeFileSync(path.join(dest, "index.json"), JSON.stringify(index, null, 2));
const total = index.reduce((n, g) => n + g.subjects.length, 0);
console.log(
  `✔ Αντιγράφηκαν ${total} μαθήματα σε ${index.length} τάξεις (${totalQuestions} ερωτήσεις) στο public/lessons`
);
