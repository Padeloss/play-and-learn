// Ανάγνωση φωναχτά με τη φωνή της συσκευής (Web Speech API, δωρεάν, χωρίς server).

const MAX_MS = 45000; // ασφάλεια: μερικοί browsers δεν ειδοποιούν ότι τελείωσαν
let session = 0;
let finish = null;
let current = null; // eslint-disable-line no-unused-vars

export const canSpeak =
  typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

if (canSpeak) window.speechSynthesis.getVoices(); // ξεκινά να φορτώνει τις φωνές

export function stopSpeaking() {
  if (!canSpeak) return;
  session++;
  window.speechSynthesis.cancel();
  const done = finish;
  finish = null;
  if (done) done();
}

// Διαβάζει τις φράσεις μία-μία. Επιστρέφει false αν η συσκευή δεν έχει ελληνική φωνή.
export function speak(parts, volume, onDone) {
  if (!canSpeak) return false;
  stopSpeaking();
  const voices = window.speechSynthesis.getVoices();
  const greek = voices.find((v) => /^el([-_]|$)/i.test(v.lang));
  if (voices.length > 0 && !greek) return false;

  const mine = ++session;
  const timer = setTimeout(() => mine === session && stopSpeaking(), MAX_MS);
  finish = () => {
    clearTimeout(timer);
    onDone();
  };
  const end = () => {
    if (mine !== session) return;
    const done = finish;
    finish = null;
    if (done) done();
  };
  parts.forEach((text, i) => {
    const u = new window.SpeechSynthesisUtterance(text);
    u.lang = "el-GR";
    if (greek) u.voice = greek;
    u.rate = 0.9;
    u.volume = volume > 0 ? volume : 1;
    u.onerror = end;
    if (i === parts.length - 1) u.onend = end;
    window.speechSynthesis.speak(u);
  });
  return true;
}

// Χωρίζει κείμενο σε προτάσεις (μικρά κομμάτια: οι browsers κόβουν τα μεγάλα κείμενα)
export function sentencesOf(text) {
  return String(text)
    .replace(/([.;!])\s+/g, "$1\n")
    .split("\n")
    .filter(Boolean);
}

// Διαβάζει ΜΙΑ πρόταση του μαθήματος. Επιστρέφει false αν δεν υπάρχει ελληνική φωνή.
// onEnd(ok): ok=false αν η συσκευή δεν μπόρεσε να διαβάσει.
export function speakSentence(text, { volume, rate, onEnd }) {
  if (!canSpeak) return false;
  stopSpeaking();
  const voices = window.speechSynthesis.getVoices();
  const greek = voices.find((v) => /^el([-_]|$)/i.test(v.lang));
  if (voices.length > 0 && !greek) return false;
  const mine = ++session;
  const u = new window.SpeechSynthesisUtterance(text);
  u.lang = "el-GR";
  if (greek) u.voice = greek;
  u.rate = rate;
  u.volume = volume > 0 ? volume : 1;
  u.onend = () => mine === session && onEnd(true);
  u.onerror = () => mine === session && onEnd(false);
  current = u; // κρατάμε αναφορά, αλλιώς το Chrome μπορεί να «χάσει» το onend
  window.speechSynthesis.speak(u);
  return true;
}
