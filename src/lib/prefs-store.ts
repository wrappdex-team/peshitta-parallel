import { languageById, type LangId } from "./languages.ts";

export type Face = "both" | "sy" | "tr";

export type Prefs = {
  theme: "day" | "night";
  words: boolean;
  face: Face;
  size: 0 | 1 | 2 | 3 | 4;
  line: 0 | 1 | 2;
  notes: boolean;
  voice: "ara" | "rex";
  deviceVoice: string;
  speed: number;
  lang: LangId;
  lang2: LangId | "none";
  /** Set only when the visitor has answered the first-run card. */
  intro?: 1;
  /** 1 once the reader has read the whole Injeel. Kept after that. */
  shroud?: 1;
  /** The Shroud theme is on. Stored only after it is unlocked. */
  shroudOn?: boolean;
  last?: { book: string; chapter: number; verse: number };
};

const DEFAULTS: Prefs = {
  theme: "day",
  words: false,
  face: "tr",
  size: 2,
  line: 1,
  notes: false,
  voice: "ara",
  deviceVoice: "",
  speed: 100,
  lang: "en",
  lang2: "none",
};

function clampSpeed(value: unknown) {
  const speed = Math.round(Number(value));
  if (!Number.isFinite(speed)) return 100;
  return Math.min(150, Math.max(50, speed));
}

/** Read a saved prefs blob. An intro value other than 1 is dropped. */
export function parseStoredPrefs(raw: string | null): Prefs {
  if (!raw) return { ...DEFAULTS };
  try {
    const parsed = JSON.parse(raw) as Partial<Prefs> & { intro?: unknown };
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { ...DEFAULTS };
    const face =
      parsed.face === "sy" || parsed.face === "tr" || parsed.face === "both"
        ? parsed.face
        : DEFAULTS.face;
    const size = [0, 1, 2, 3, 4].includes(Number(parsed.size))
      ? (Number(parsed.size) as 0 | 1 | 2 | 3 | 4)
      : DEFAULTS.size;
    const line = [0, 1, 2].includes(Number(parsed.line))
      ? (Number(parsed.line) as 0 | 1 | 2)
      : DEFAULTS.line;
    const voice = parsed.voice === "rex" ? "rex" : "ara";
    const deviceVoice =
      typeof parsed.deviceVoice === "string" ? parsed.deviceVoice.slice(0, 300) : "";
    const speed = clampSpeed(parsed.speed);
    const lang2 =
      parsed.lang2 && parsed.lang2 !== "none" ? languageById(String(parsed.lang2)).id : "none";
    const saved = parsed.last;
    const last =
      saved && typeof saved.book === "string"
        ? { book: saved.book, chapter: Number(saved.chapter) || 1, verse: Number(saved.verse) || 1 }
        : undefined;
    const prefs: Prefs = {
      ...DEFAULTS,
      ...parsed,
      face,
      size,
      line,
      voice,
      deviceVoice,
      speed,
      lang: languageById(typeof parsed.lang === "string" ? parsed.lang : "en").id,
      lang2,
      last,
    };
    if (parsed.intro === 1) prefs.intro = 1;
    else delete prefs.intro;
    if (parsed.shroud === 1) prefs.shroud = 1;
    else delete prefs.shroud;
    if (prefs.shroud === 1 && parsed.shroudOn === true) prefs.shroudOn = true;
    else delete prefs.shroudOn;
    return prefs;
  } catch {
    return { ...DEFAULTS };
  }
}

export type VisitorStanding = "new" | "pending" | "answered" | "returning";

/**
 * Decide from the prefs object already in storage. No extra localStorage key.
 * A returning visitor already had an object with no intro field.
 * intro 0 means this device wrote (for example the last verse) before anyone answered.
 * intro 1 means they answered. Any other intro value is ignored, like the parser.
 */
export function visitorStanding(raw: string | null): VisitorStanding {
  if (!raw) return "new";
  try {
    const parsed = JSON.parse(raw) as { intro?: unknown } | null;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return "new";
    if (parsed.intro === 1) return "answered";
    if (parsed.intro === 0) return "pending";
    return "returning";
  } catch {
    return "new";
  }
}

/** True when the card should stay closed: they answered, or the prefs predate the card. */
export function isIntroduced(raw: string | null) {
  const standing = visitorStanding(raw);
  return standing === "answered" || standing === "returning";
}
