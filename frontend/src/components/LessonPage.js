import React, { useEffect, useMemo, useRef, useState } from "react";
import { sentencesOf, speakSentence, stopSpeaking } from "../speech";

// «Άκου το μάθημα»: η περίληψη ενός κεφαλαίου διαβάζεται φωναχτά, πρόταση-πρόταση.
// Η πρόταση που ακούγεται φωτίζεται· πατώντας μια πρόταση, η ανάγνωση συνεχίζει από εκεί.
const RATES = [
  { value: 0.8, label: "Αργά" },
  { value: 0.95, label: "Κανονικά" },
  { value: 1.15, label: "Γρήγορα" },
];
const RATE_KEY = "playandlearn-rate";

function savedRate() {
  try {
    const v = Number(localStorage.getItem(RATE_KEY));
    return RATES.some((r) => r.value === v) ? v : 0.95;
  } catch {
    return 0.95;
  }
}

export default function LessonPage({ url, subjectName, chapter, nextChapter, volume, onBack, onQuiz, onNext }) {
  const [lesson, setLesson] = useState(null);
  const [error, setError] = useState(false);
  const [voiceError, setVoiceError] = useState(false);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [done, setDone] = useState(false);
  const [rate, setRate] = useState(savedRate);
  const activeRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => !cancelled && setLesson(d))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [url]);

  // Όλες οι προτάσεις στη σειρά, μαζί με τους τίτλους
  const { blocks, lines } = useMemo(() => {
    const all = [];
    const add = (text) => all.push(text) - 1;
    const list = ((lesson && lesson.sections) || []).map((s) => ({
      title: { text: s.title, i: add(s.title) },
      items: sentencesOf(s.text).map((t) => ({ text: t, i: add(t) })),
    }));
    if (lesson && lesson.remember.length > 0) {
      list.push({
        remember: true,
        title: { text: "Τι να θυμάσαι", i: add("Τι να θυμάσαι") },
        items: lesson.remember.map((t) => ({ text: t, i: add(t) })),
      });
    }
    return { blocks: list, lines: all };
  }, [lesson]);

  // Διάβασε την τρέχουσα πρόταση και μετά προχώρα στην επόμενη
  useEffect(() => {
    if (!playing || !lines[at]) return undefined;
    const started = speakSentence(lines[at], {
      volume,
      rate,
      onEnd: (ok) => {
        if (!ok) {
          setPlaying(false);
          setVoiceError(true);
        } else if (at + 1 < lines.length) {
          setAt(at + 1);
        } else {
          setPlaying(false);
          setDone(true);
        }
      },
    });
    if (!started) {
      setPlaying(false);
      setVoiceError(true);
    }
    return () => stopSpeaking();
  }, [playing, at, lines, rate, volume]);

  useEffect(() => {
    if (playing && activeRef.current) {
      activeRef.current.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, [playing, at]);

  // Η οθόνη δεν σβήνει όσο ακούει το παιδί (αλλιώς σταματά και η φωνή)
  useEffect(() => {
    if (!playing || !navigator.wakeLock) return undefined;
    let lock = null;
    let ended = false;
    navigator.wakeLock
      .request("screen")
      .then((l) => {
        if (ended) l.release();
        else lock = l;
      })
      .catch(() => {});
    return () => {
      ended = true;
      if (lock) lock.release().catch(() => {});
    };
  }, [playing]);

  function start(from) {
    setVoiceError(false);
    setDone(false);
    setAt(from);
    setPlaying(true);
  }

  function changeRate(v) {
    setRate(v);
    try {
      localStorage.setItem(RATE_KEY, String(v));
    } catch {
      /* δεν πειράζει */
    }
  }

  // Πήγαινε στην προηγούμενη/επόμενη παράγραφο
  function jump(step) {
    const starts = blocks.map((b) => b.title.i);
    let k = 0;
    starts.forEach((s, i) => {
      if (s <= at) k = i;
    });
    start(starts[Math.min(starts.length - 1, Math.max(0, k + step))]);
  }

  const line = (x) => (
    <span
      key={x.i}
      ref={x.i === at ? activeRef : null}
      className={`line${x.i === at && (playing || at > 0) ? " active" : ""}`}
      onClick={() => start(x.i)}
    >
      {x.text}{" "}
    </span>
  );

  return (
    <>
      <button className="link back-link" onClick={onBack}>
        ← {subjectName}
      </button>
      <h1>
        <span className="emoji" aria-hidden="true">
          🎧
        </span>{" "}
        {chapter.title}
      </h1>
      {error && (
        <p className="error" role="alert">
          Δεν φορτώθηκε το μάθημα. Έλεγξε τη σύνδεση και δοκίμασε ξανά.
        </p>
      )}
      {!error && !lesson && <p className="muted">Φόρτωση…</p>}
      {lesson && (
        <>
          <div className="player panel">
            <div className="player-main">
              <button className="secondary" onClick={() => jump(-1)} aria-label="Προηγούμενη παράγραφος">
                ⏮
              </button>
              <button className="primary" onClick={() => (playing ? setPlaying(false) : start(done ? 0 : at))}>
                {playing ? "⏸ Παύση" : done ? "↻ Από την αρχή" : at > 0 ? "▶ Συνέχισε" : "▶ Άκου το μάθημα"}
              </button>
              <button className="secondary" onClick={() => jump(1)} aria-label="Επόμενη παράγραφος">
                ⏭
              </button>
            </div>
            <div className="player-rates" role="group" aria-label="Ταχύτητα ανάγνωσης">
              {RATES.map((r) => (
                <button key={r.value} className="chip" aria-pressed={rate === r.value} onClick={() => changeRate(r.value)}>
                  {r.label}
                </button>
              ))}
            </div>
            {voiceError && (
              <p role="alert">
                Η συσκευή σου δεν μπόρεσε να διαβάσει ελληνικά. Στο Android δες στις ρυθμίσεις «Μετατροπή κειμένου σε
                ομιλία» και κατέβασε τα Ελληνικά.
              </p>
            )}
          </div>

          <div className="lesson">
            {blocks.map((b) => (
              <section key={b.title.i} className={b.remember ? "remember panel" : undefined}>
                <h2>{line(b.title)}</h2>
                {b.remember ? (
                  <ul>
                    {b.items.map((x) => (
                      <li key={x.i}>{line(x)}</li>
                    ))}
                  </ul>
                ) : (
                  <p>{b.items.map(line)}</p>
                )}
              </section>
            ))}
          </div>
          <p className="muted small-note">
            Σύντομη περίληψη για επανάληψη. Δεν αντικαθιστά το σχολικό βιβλίο.
          </p>
          <div className="actions">
            <button className="primary" onClick={onQuiz}>
              Παίξε το κουίζ ({chapter.count})
            </button>
            {nextChapter && (
              <button className="secondary" onClick={onNext}>
                Επόμενο μάθημα: {nextChapter.title}
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}
