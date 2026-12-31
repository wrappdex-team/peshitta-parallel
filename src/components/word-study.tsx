import { languageById, type LangId } from "@/lib/languages";
import { loadSyriacSearch, rootRoman, syriacWords, type WordStudy } from "@/lib/scripture";
import { hebrewConsonants, hebrewReading, rootSpeech } from "@/lib/hebrew-root";
import { COGNATES, sayGloss } from "@/lib/word-say";
import { loadLemmas, parseLong, provenanceLine, scholarLine, type Lemma, type WordToken } from "@/lib/word-data";
import { BOOKS } from "@/data/edition";
import { Link } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { readingSessionLive } from "@/lib/speech-lock";

type Line = {
  id: string;
  label: string;
  text: string;
  speak: string;
  tts: string;
  face: string;
  dir: "ltr" | "rtl";
  hint?: string;
};

function StudyMethod({ study }: { study: WordStudy }) {
  const word = <span className="font-syriac text-lg text-syriac" lang="syr" dir="rtl">{study.word}</span>;
  if (study.rootNote.includes("is a name")) {
    return <p className="mt-3 text-sm leading-relaxed">{word} is a name. The letters are the spelling, not a verb root.</p>;
  }
  const other = study.kin[0];
  return (
    <p className="mt-3 text-sm leading-relaxed">
      {study.gloss ? <>{word}, glossed “{study.gloss}.”</> : <>No gloss is settled for {word}.</>}
      {study.root.length > 0 && (
        <>
          {" "}
          The consonants are <span className="font-syriac text-lg text-syriac" lang="syr" dir="rtl">{study.root.join(" · ")}</span>.
        </>
      )}
      {other && (
        <>
          {" "}
          Another form of this root in this Injeel is <span className="font-syriac text-lg text-syriac" lang="syr" dir="rtl">{other.word}</span>
          {other.gloss ? `, ${other.gloss}` : ""}.
        </>
      )}
    </p>
  );
}

const PREFIX_SOUND: Record<string, string> = { "ܘ": "w", "ܕ": "d", "ܒ": "b", "ܠ": "l" };

function syriacSay(study: WordStudy) {
  const sounds = study.prefixes.map((part) => PREFIX_SOUND[part.sy] || "").join("");
  let stem = (study.roman || study.gloss || "").trim().replace(/^(and|of|in|to|that)\s+/i, "");
  if (!stem) stem = study.gloss;
  if (!sounds) return stem;
  if (stem.toLowerCase().startsWith(sounds)) return stem;
  if (new RegExp(`^${sounds}[\\s\\-']`, "i").test(stem)) return stem;
  return `${sounds}-${stem}`;
}

function linesFor(study: WordStudy, langs: LangId[]): Line[] {
  const lines: Line[] = [];
  const pronounced = syriacSay(study);
  if (pronounced) {
    lines.push({
      id: "syr",
      label: "Classical Syriac",
      text: pronounced,
      speak: pronounced.replace(/'/g, ""),
      tts: "en-US",
      face: "font-serif",
      dir: "ltr",
    });
  }
  const rootKey = study.root.join("");
  const cognate = COGNATES[rootKey];
  for (const lang of langs) {
    const language = languageById(lang);
    if (lang === "aii") {
      lines.push({
        id: lang,
        label: language.label,
        text: study.word,
        speak: pronounced.replace(/'/g, "") || study.word,
        tts: "ar",
        face: "font-syriac text-2xl",
        dir: "rtl",
      });
      continue;
    }
    if (lang === "he") {
      const reading = hebrewReading(study);
      const letters = hebrewConsonants(study.root);
      lines.push({
        id: lang,
        label: language.label,
        text: reading?.text || (letters.length ? letters.join(" · ") : ""),
        speak: reading?.speak || "",
        hint: reading
          ? `${reading.speak.replace(/ /g, "-")}${reading.note.startsWith("A name") ? "" : ` · ${reading.note}`}`
          : "The vowels of this root are not settled, so it is not spoken.",
        tts: "en-US",
        face: "font-hebrew text-xl",
        dir: "rtl",
      });
      continue;
    }
    const said = study.gloss ? sayGloss(study.gloss, lang) : "";
    const rtl = /[\u0590-\u05FF\u0600-\u06FF\u0700-\u074F]/.test(said);
    lines.push({
      id: lang,
      label: language.label,
      text: said,
      speak: said,
      tts: language.tts === "en" ? "en-US" : language.tts,
      face: rtl
        ? lang === "ar"
          ? "font-arab text-xl"
          : "font-serif"
        : lang === "el"
          ? "font-greek"
          : lang === "ru"
            ? "font-cyr"
            : lang === "zh"
              ? "font-han"
              : lang === "ja"
                ? "font-kana"
                : "font-serif",
      dir: rtl ? "rtl" : "ltr",
    });
  }
  const spokenRoot = rootSpeech(rootKey);
  if (cognate && !lines.some((line) => line.text === cognate.he || line.text.endsWith(cognate.he))) {
    lines.push({
      id: "cognate-he",
      label: "Hebrew cognate",
      text: cognate.he,
      speak: spokenRoot || "",
      hint: spokenRoot ? spokenRoot.replace(/ /g, "-") : undefined,
      tts: "en-US",
      face: "font-hebrew text-xl",
      dir: "rtl",
    });
  }
  if (cognate && !lines.some((line) => line.text === cognate.ar)) {
    lines.push({
      id: "cognate-ar",
      label: "Arabic cognate",
      text: cognate.ar,
      speak: cognate.ar,
      tts: "ar-SA",
      face: "font-arab text-xl",
      dir: "rtl",
    });
  }
  return lines;
}

function speakLine(line: Line, rate: number) {
  return new Promise<void>((resolve) => {
    const synth = window.speechSynthesis;
    if (!synth || !line.speak.trim()) {
      resolve();
      return;
    }
    const utter = new SpeechSynthesisUtterance(line.speak);
    utter.lang = line.tts;
    const android = /android/i.test(navigator.userAgent);
    if (!android) {
      const voice = synth.getVoices().find((item) => item.lang.toLowerCase().startsWith(line.tts.slice(0, 2).toLowerCase()));
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang;
      }
    }
    utter.rate = rate;
    utter.onend = () => resolve();
    utter.onerror = () => resolve();
    synth.speak(utter);
  });
}

function studyForToken(study: WordStudy, token?: WordToken, lemma?: Lemma | null): WordStudy {
  if (!token) return study;
  const number = token.p.split(".")[0] === "NUM";
  const prefixes = token.pre
    ? [...token.pre].map((sy, index) => ({ sy, gloss: token.prf?.[index] ?? "" }))
    : [];
  const suffixes = token.suf ? [{ sy: token.suf, gloss: token.sfn ?? "" }] : [];
  let stem = token.w;
  if (token.pre && stem.startsWith(token.pre)) stem = stem.slice(token.pre.length);
  if (token.suf && stem.endsWith(token.suf)) stem = stem.slice(0, -token.suf.length);
  const root = lemma?.root ? [...lemma.root] : [];
  return {
    ...study,
    gloss: token.g,
    roman: token.say || study.roman,
    note: token.n || study.note,
    prefixes,
    stem: stem || token.w,
    suffixes,
    via: "",
    root: number ? [] : root,
    rootKind: "skeleton",
    rootNote: number
      ? "This is a number. The letters are the spelling, not a verb root."
      : root.length
        ? "The root is the one stored on this word’s lemma."
        : "No root is stored on this lemma.",
    kin: number ? [] : study.kin,
  };
}

export function WordStudySheet({
  study: rawStudy,
  langs,
  onPick,
  word,
}: {
  study: WordStudy;
  langs: LangId[];
  onPick: (surface: string) => void;
  word?: { token: WordToken; book: string };
}) {
  const token = word?.token;
  const [lemma, setLemma] = useState<Lemma | null>(null);
  const study = studyForToken(rawStudy, token, lemma);
  const pronounced = token?.say || syriacSay(study);
  const reading = hebrewReading(study);
  const lines = linesFor(study, langs).map((line) =>
    token && line.id === "syr" ? { ...line, text: token.say, speak: token.say } : line,
  );
  if (token?.say && !lines.some((line) => line.id === "syr")) {
    lines.unshift({
      id: "syr",
      label: "Classical Syriac",
      text: token.say,
      speak: token.say,
      tts: "en-US",
      face: "font-serif",
      dir: "ltr",
    });
  }
  const [busy, setBusy] = useState("");
  const run = useRef(0);
  const cognate = COGNATES[study.root.join("")];
  const chapterReading = readingSessionLive();

  useEffect(() => {
    if (!word) {
      setLemma(null);
      return;
    }
    let live = true;
    void loadLemmas(word.book).then((rows) => {
      if (live) setLemma(rows.find((row) => row.id === word.token.l) ?? null);
    });
    return () => {
      live = false;
    };
  }, [word]);

  useEffect(() => {
    return () => {
      run.current += 1;
      if (!readingSessionLive()) window.speechSynthesis?.cancel();
    };
  }, [study.word]);

  async function play(line: Line | "all") {
    if (readingSessionLive()) return;
    const token = run.current + 1;
    run.current = token;
    window.speechSynthesis?.cancel();
    const queue = line === "all" ? lines.filter((item) => item.speak && !item.id.startsWith("cognate")) : [line];
    setBusy(line === "all" ? "all" : line.id);
    for (const item of queue) {
      if (run.current !== token) return;
      await speakLine(item, item.hint ? 0.68 : item.id === "syr" ? 0.72 : 0.9);
    }
    if (run.current === token) setBusy("");
  }

  const parts = [
    ...study.prefixes.map((part) => ({ ...part, role: "prefix" })),
    { sy: study.stem, gloss: study.gloss, role: "stem" },
    ...study.suffixes.map((part) => ({ ...part, role: "ending" })),
  ];

  return (
    <div>
      <p tabIndex={-1} data-modal-initial className="font-syriac text-4xl text-syriac" lang="syr" dir="rtl">
        {study.word}
      </p>
      {(pronounced || study.roman) ? <p className="mt-1 text-sm text-gold">{pronounced || study.roman}</p> : null}
      {token?.tr ? <p className="text-xs text-gold" dir="ltr">{token.tr}</p> : null}
      <p className="mt-2 font-serif text-xl">{study.gloss || "No gloss is settled for this form."}</p>
      <StudyMethod study={study} />
      {study.via && <p className="mt-2 text-sm leading-relaxed text-muted">{study.via}</p>}
      {study.note && <p className="mt-2 text-sm leading-relaxed">{study.note}</p>}
      {!token && study.source ? <p className="mt-2 text-sm">Source: {study.source}</p> : null}

      {token ? <InThisVerse token={token} /> : null}
      {token ? <Dictionary lemma={lemma} /> : null}
      {token ? <SpellingPlaces w={token.w} /> : null}

      <p className="mt-5 text-xs tracking-widest text-gold">BUILD</p>
      <div className="mt-2 flex flex-wrap gap-2" dir="ltr">
        {parts.map((part, index) => (
          <div key={`${part.role}-${part.sy}-${index}`} className="rounded-md border border-line px-2 py-1 text-center">
            <span className="block font-syriac text-2xl text-syriac" lang="syr">
              {part.sy}
            </span>
            <span dir="ltr" className="block text-xs text-muted">
              {part.role === "stem" ? (study.prefixes.length || study.suffixes.length ? "stem" : "form") : part.role}
              {part.role !== "stem" && part.gloss ? ` · ${part.gloss}` : ""}
            </span>
          </div>
        ))}
      </div>

      <p className="mt-5 text-xs tracking-widest text-gold">
        {study.rootKind === "triliteral" ? "TRILITERAL" : "CONSONANTS"}
      </p>
      {study.root.length > 0 ? (
        <div className="mt-2">
          <p className="font-syriac text-3xl text-syriac" lang="syr" dir="rtl">
            {study.root.join(" · ")}
          </p>
          <p dir="ltr" className="mt-1 font-serif text-gold">
            {rootRoman(study.root)}
          </p>
          {hebrewConsonants(study.root).length > 0 && (
            <p className="mt-3 font-hebrew text-2xl text-syriac" dir="rtl" lang="he">
              {hebrewConsonants(study.root).join(" · ")}
            </p>
          )}
          {reading && (
            <p className="mt-1 text-sm text-gold">
              <span className="font-hebrew text-xl" dir="rtl" lang="he">
                {reading.text}
              </span>
              <span dir="ltr"> · {reading.speak.replace(/ /g, "-")}</span>
            </p>
          )}
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted">No root consonants to show.</p>
      )}
      <p className="mt-1 text-sm text-muted">{study.rootNote}</p>
      {cognate && (
        <p className="mt-1 text-sm text-muted">
          Related forms of this root, not the sense of the verse: {cognate.gloss}. Hebrew {cognate.he}. Arabic {cognate.ar}.
        </p>
      )}

      {study.kin.length > 0 && (
        <>
          <p className="mt-5 text-xs tracking-widest text-gold">SAME ROOT IN THIS INJEEL</p>
          <div className="mt-2 flex flex-wrap gap-2" dir="rtl">
            {study.kin.map((item) => (
              <button
                key={item.word}
                type="button"
                onClick={() => onPick(item.word)}
                className="rounded-md border border-line px-2 py-1 text-center"
              >
                <span className="block font-syriac text-xl text-syriac" lang="syr">
                  {item.word}
                </span>
                <span dir="ltr" className="block max-w-36 text-xs text-muted">
                  {item.gloss || item.roman || "·"}
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      <div className="mt-5 flex items-center justify-between">
        <p className="text-xs tracking-widest text-gold">HEAR IT</p>
        {chapterReading ? (
          <p className="text-sm text-muted">The reading is still going.</p>
        ) : (
          <button type="button" className="inline-flex min-h-11 items-center gap-2 text-garnet" onClick={() => play("all")}>
            <Play className="size-4" />
            {busy === "all" ? "Speaking" : "All open tongues"}
          </button>
        )}
      </div>
      <ul className="mt-1">
        {lines.map((line) => (
          <li key={line.id} className="flex items-center gap-3 border-b border-line py-2">
            <button
              type="button"
              className="flex size-11 shrink-0 items-center justify-center text-garnet disabled:opacity-40"
              aria-label={`Say ${line.label}`}
              disabled={!line.speak || chapterReading}
              onClick={() => play(line)}
            >
              <Play className="size-4" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-gold">{line.label}</p>
              <p dir={line.dir} className={line.face}>
                {line.text || "No settled word in this tongue yet."}
              </p>
              {line.hint && <p dir="ltr" className="text-xs text-gold">{line.hint}</p>}
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        Syriac is spoken from its romanization. Hebrew is spoken from the pronunciation written under the word, slowly, one syllable at a time, so the vowels are the ones settled here and not a guess by the phone. A cognate is the same root in Hebrew or Arabic, not a second translation of the verse.
      </p>
      <p className="mt-4 text-sm">{token ? provenanceLine(token) : "Draft, not reviewed by a scholar"}</p>
    </div>
  );
}

function InThisVerse({ token }: { token: WordToken }) {
  const letters = [...(token.pre ?? "")];
  const note = scholarLine(token.flag);
  return (
    <div>
      <p className="mt-5 text-xs tracking-widest text-gold">IN THIS VERSE</p>
      <p className="mt-2 text-sm">Literal: {token.lit ?? token.g}</p>
      {token.ctx && token.ctx !== token.g ? <p className="text-sm">In context: {token.ctx}</p> : null}
      <p className="text-sm">{parseLong(token.p)}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {letters.map((sy, index) => (
          <span key={`${sy}-${index}`} className="rounded-md border border-line px-2 py-1 text-center">
            <span className="block font-syriac text-xl text-syriac" lang="syr">{sy}</span>
            <span className="block text-xs">{token.prf?.[index]}</span>
          </span>
        ))}
        {token.suf ? (
          <span className="rounded-md border border-line px-2 py-1 text-center">
            <span className="block font-syriac text-xl text-syriac" lang="syr">{token.suf}</span>
            <span className="block text-xs">{token.sfn}</span>
          </span>
        ) : null}
      </div>
      {token.n ? <p className="mt-2 text-sm leading-relaxed">{token.n}</p> : null}
      {note ? <p className="mt-2 text-sm">{note}</p> : null}
    </div>
  );
}

function Dictionary({ lemma }: { lemma: Lemma | null }) {
  return (
    <div>
      <p className="mt-5 text-xs tracking-widest text-gold">DICTIONARY</p>
      {lemma ? (
        <>
          <p className="mt-2 font-syriac text-2xl text-syriac" lang="syr" dir="rtl">{lemma.sy}</p>
          <p className="text-sm text-gold" dir="ltr">{lemma.say} · {lemma.tr}</p>
          {lemma.root ? <p className="text-sm">Root <span className="font-syriac text-lg text-syriac" lang="syr" dir="rtl">{lemma.root}</span></p> : null}
          <p className="text-sm">{lemma.gloss}</p>
          <p className="text-sm">{lemma.src.length ? lemma.src.join(", ") : "Source not yet attached."}</p>
        </>
      ) : (
        <p className="mt-2 text-sm">Source not yet attached.</p>
      )}
    </div>
  );
}

function SpellingPlaces({ w }: { w: string }) {
  const [rows, setRows] = useState<{ count: number; hits: { book: string; ch: number; v: number; name: string }[] } | null>(null);
  const [open, setOpen] = useState(false);
  async function show() {
    if (rows) return;
    const found = await loadSyriacSearch();
    const hits: { book: string; ch: number; v: number; name: string }[] = [];
    let count = 0;
    for (const [book, ch, v, sy] of found) {
      const n = syriacWords(sy).filter((word) => word === w).length;
      if (!n) continue;
      count += n;
      hits.push({ book, ch, v, name: BOOKS.find((item) => item.id === book)?.name ?? book });
    }
    setRows({ count, hits });
  }
  const shown = rows ? (open ? rows.hits : rows.hits.slice(0, 20)) : [];
  const more = rows ? Math.max(0, rows.hits.length - 20) : 0;
  return (
    <div>
      <p className="mt-5 text-xs tracking-widest text-gold">EVERY OCCURRENCE (same spelling)</p>
      <button type="button" className="mt-2 min-h-11 text-left text-garnet" onClick={() => void show()}>
        Show every place this spelling occurs
      </button>
      {rows ? (
        <>
          <p className="mt-2 text-sm">{rows.count} · same spelling</p>
          <ul>
            {shown.map((hit) => (
              <li key={`${hit.book}:${hit.ch}:${hit.v}`}>
                <Link to="/read/$book/$chapter" params={{ book: hit.book, chapter: String(hit.ch) }} hash={`v-${hit.v}`} className="inline-flex min-h-11 items-center text-garnet">
                  {hit.name} {hit.ch}:{hit.v}
                </Link>
              </li>
            ))}
          </ul>
          {more > 0 ? (
            <button type="button" className="min-h-11" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
              {open ? "Show fewer" : `+ ${more} more`}
            </button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
