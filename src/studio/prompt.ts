/**
 * Verse-aware prompts and lyrics. The verse is quoted, never edited.
 * Every prompt carries the reverence guard; every output carries its label.
 */
import type { CenturyStyle } from "./styles.ts";

/** A century preset, or a reader's custom pre-prompt, used only as style text. */
export type StylePrompt = Pick<CenturyStyle, "prompt">;

export type Verse = { v: number; en: string; sy?: string };
export const REVERENCE = "Reverent, dignified sacred art. No gore, no nudity, no mockery, no modern objects or logos. No text, letters or captions in the image.";
export const ASPECTS = ["1:1", "4:5", "3:2", "16:9", "9:16"] as const;
export type Aspect = (typeof ASPECTS)[number];

function quote(text: string, max = 600) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

export function stillPrompt(ref: string, verses: Verse[], style: StylePrompt) {
  const text = quote(verses.map((verse) => verse.en).join(" "));
  return `${style.prompt}. Depict the scene of ${ref}: “${text}”. ${REVERENCE}`;
}

/** Light check before a request leaves the tab. Providers keep their own safety systems. */
export function irreverent(text: string) {
  // The guard itself says "no gore, no nudity…": only what the reader asks for counts.
  const asked = text.split(REVERENCE).join(" ").replace(/\b(?:no|without|avoid)\s+[\w-]+/gi, " ");
  return /\b(nude|naked|gore|blood\s*bath|sexy|porn|mock(?:ing|ery)?\s+(?:jesus|christ|god)|satanic\s+ritual)\b/i.test(asked);
}

export type SongLanguage = "english" | "syriac" | "both";

export function lyricsFor(verses: Verse[], language: SongLanguage) {
  const lines: string[] = [];
  for (const verse of verses) {
    const en = verse.en.replace(/\s+/g, " ").trim();
    const sy = (verse.sy ?? "").replace(/\s+/g, " ").trim();
    if (language !== "english" && sy) lines.push(sy);
    if (language !== "syriac" || !sy) lines.push(en);
  }
  return lines.length > 1 ? `[Verse]\n${lines.join("\n")}` : `[Verse]\n${lines[0] ?? ""}`;
}

export type SongShape = { genre: string; mood: string; bpm: number; vocal: string; seconds: number; language: SongLanguage };

export function songPrompt(ref: string, shape: SongShape) {
  const voice = shape.vocal === "instrumental" ? "instrumental only, no vocals" : `${shape.vocal} vocals singing the given lyrics exactly`;
  const tongue = shape.language === "syriac" ? "sung in Classical Syriac (Aramaic)" : shape.language === "both" ? "alternating Classical Syriac (Aramaic) and English lines" : "sung in English";
  return `A reverent ${shape.genre} piece setting ${ref} to music, ${shape.mood} mood, about ${shape.bpm} BPM, ${voice}, ${tongue}, about ${shape.seconds} seconds. Sacred and dignified.`;
}

/** Video holds one passage. A longer selection is refused, never trimmed. */
export const VIDEO_VERSE_CAP = 6;

/** One prompt for the whole passage. Every verse is quoted. Null when empty or past the cap, so a later verse is not dropped. */
export function videoPrompt(ref: string, verses: Verse[], style: StylePrompt): string | null {
  if (!verses.length || verses.length > VIDEO_VERSE_CAP) return null;
  const text = verses.map((verse) => verse.en.replace(/\s+/g, " ").trim()).join(" ");
  return `${style.prompt}, as one continuous cinematic shot with gentle camera movement. Scene of ${ref}: “${text}”. ${REVERENCE.replace(" in the image", " on screen")}`;
}

export type Made = { kind: "still" | "song" | "film" | "voice" | "sermon"; provider: string; model: string; ref: string };

/** The line shown with, and stored beside, everything Studio makes. */
export function labelFor(made: Made) {
  const kind = made.kind === "sermon" ? "AI-generated sermon" : "AI-generated";
  return `${kind} · ${made.provider} · ${made.model} · ${made.ref} · not reviewed`;
}

export function fileName(ref: string, detail: string, ext: string) {
  const slug = `${ref}-${detail}`
    .toLowerCase()
    .replace(/[–:]/g, "-")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return `injeel-${slug}.${ext}`;
}
