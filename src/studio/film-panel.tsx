import { useEffect, useRef, useState } from "react";
import {
  frameBlock,
  framePolicy,
  makeShot,
  type FilmAspect,
  type FilmFrame,
} from "./adapters/film.ts";
import { provider, type ProviderId } from "./catalog.ts";
import { Advanced, CUSTOM_STYLE_ID, StyleSelect } from "./controls.tsx";
import { prepareFrame } from "./frame.ts";
import { patchStudioPrefs, readStudioPrefs, scopeRef, scopeVerses } from "./prefs.ts";
import { irreverent, VIDEO_VERSE_CAP, videoPrompt } from "./prompt.ts";
import { ResultCard, type Output } from "./result.tsx";
import { STYLES, styleById } from "./styles.ts";
import { Engine, type PanelProps } from "./workspace.tsx";

const ASPECTS: FilmAspect[] = ["16:9", "9:16", "1:1"];
const LENGTHS = [5, 8, 10];
type Held = { mime: "image/jpeg"; dataUrl: string };

function FrameSlot({
  label,
  slot,
  frame,
  disabled,
  busy,
  reason,
  onFile,
  onClear,
}: {
  label: string;
  slot: "start" | "end";
  frame: Held | null;
  disabled: boolean;
  busy: boolean;
  reason: string;
  onFile: (file: File) => void;
  onClear: () => void;
}) {
  return (
    <div className="min-w-0" data-studio-frame={slot}>
      <div className={`studio-frame${disabled ? " is-disabled" : ""}`}>
        <label className={`flex min-w-0 flex-1 cursor-pointer items-center gap-2 ${disabled ? "pointer-events-none" : ""}`}>
          {frame ? <img src={frame.dataUrl} alt="" /> : <span className="studio-frame-plus" aria-hidden="true">+</span>}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm">{label}</span>
            <span className="block truncate text-xs text-muted">{frame ? "Photo ready" : "Add a photo"}</span>
          </span>
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={`${label} photo`} aria-describedby={reason ? `${slot}-frame-why` : undefined} disabled={disabled || busy} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) onFile(file); }} />
        </label>
        {frame && (
          <button type="button" className="min-h-11 min-w-11 text-lg leading-none text-garnet" aria-label={`Remove ${label.toLowerCase()}`} disabled={busy} onClick={onClear}>×</button>
        )}
      </div>
      {reason && (
        <p id={`${slot}-frame-why`} className="mt-1 text-xs leading-snug text-muted">
          {reason}
        </p>
      )}
    </div>
  );
}

export function FilmPanel({ scope, keys, onConnect, onMade }: PanelProps) {
  const prefs = readStudioPrefs();
  const able = (Object.keys(keys) as ProviderId[]).filter((id) => provider(id).caps.film?.length);
  const [engine, setEngine] = useState<ProviderId | "">(able[0] ?? "");
  const model = engine ? provider(engine).caps.film?.[0] : undefined;
  const [styleId, setStyleId] = useState(
    prefs.style === CUSTOM_STYLE_ID ? CUSTOM_STYLE_ID : styleById(prefs.style).id,
  );
  const [customStyle, setCustomStyle] = useState(
    typeof prefs.customStyle === "string" ? prefs.customStyle : "",
  );
  const [aspect, setAspect] = useState<FilmAspect>("16:9");
  const [seconds, setSeconds] = useState(5);
  const [start, setStart] = useState<Held | null>(null);
  const [end, setEnd] = useState<Held | null>(null);
  const [frameNote, setFrameNote] = useState("");
  const [prompt, setPrompt] = useState("");
  const [edited, setEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [output, setOutput] = useState<Output | null>(null);
  const gen = useRef(0);
  const stylePrompt = styleId === CUSTOM_STYLE_ID ? customStyle.trim() : styleById(styleId).prompt;
  const styleName = styleId === CUSTOM_STYLE_ID ? "custom" : styleById(styleId).id;
  const verses = scopeVerses(scope);
  const ref = scopeRef(scope);
  const over = verses.length > VIDEO_VERSE_CAP;
  const drafted = videoPrompt(ref, verses, { prompt: stylePrompt });
  const verseKey = `${scope.book}:${scope.chapter}:${verses.map((verse) => verse.v).join(",")}`;
  const seenVerses = useRef(verseKey);
  const policy = framePolicy(engine || "free");
  const frameWhy = frameBlock(policy, Boolean(start), Boolean(end));
  const ready = Boolean(
    engine &&
    model &&
    drafted &&
    prompt.trim() &&
    !over &&
    !frameWhy &&
    (styleId !== CUSTOM_STYLE_ID || customStyle.trim()),
  );

  useEffect(() => {
    const moved = seenVerses.current !== verseKey;
    seenVerses.current = verseKey;
    if (moved) {
      gen.current += 1;
      setEdited(false);
      setOutput(null);
      setPrompt(drafted ?? "");
      return;
    }
    if (!edited) setPrompt(drafted ?? "");
  }, [verseKey, drafted, edited]);

  async function pick(which: "start" | "end", file: File) {
    const prepared = await prepareFrame(file);
    if (!prepared.ok) return setFrameNote(prepared.error);
    setFrameNote("");
    if (which === "start") setStart(prepared);
    else setEnd(prepared);
  }

  async function make() {
    if (!engine || !model || !ready) return;
    const text = prompt.trim();
    if (irreverent(text))
      return setStatus(
        "Studio keeps sacred film reverent. Please describe this video more gently.",
      );
    const n = ++gen.current;
    setBusy(true);
    setStatus(`Making one video with ${provider(engine).name}…`);
    const frames: { startFrame?: FilmFrame; endFrame?: FilmFrame } = {};
    if (start) frames.startFrame = start;
    if (end) frames.endFrame = end;
    const out = await makeShot({
      id: engine,
      key: keys[engine] as string,
      model: model.id,
      prompt: text,
      seconds,
      aspect,
      ...frames,
    });
    if (gen.current !== n) return;
    setBusy(false);
    if (!out.ok) return setStatus(out.error);
    const made: Output = {
      kind: "film",
      provider: provider(engine).name,
      model: model.label,
      ref,
      src: out.src,
      mime: out.mime,
      detail: styleName,
      prompt: text,
    };
    setOutput(made);
    setStatus("Video ready.");
    onMade?.(made);
  }

  if (!able.length) return <Engine cap="film" keys={keys} onConnect={onConnect} />;
  const select = "min-h-11 w-full min-w-0 max-w-full bg-transparent text-ink";
  const radio = (on: boolean) =>
    `min-h-11 px-2 ${on ? "text-garnet underline underline-offset-4" : "text-muted"}`;
  const endOff = !policy.end || (policy.endNeedsStart && !start);
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4" data-studio-film="">
      <label className="grid min-w-0 text-sm text-muted">
        With
        <select
          aria-label="Film provider"
          disabled={busy}
          className={select}
          value={engine}
          onChange={(event) => setEngine(event.target.value as ProviderId)}
        >
          {able.map((id) => (
            <option key={id} value={id}>
              {provider(id).name} · {provider(id).caps.film?.[0].label}
            </option>
          ))}
        </select>
      </label>
      <StyleSelect
        label="Style"
        value={styleId}
        options={STYLES.map((row) => ({ id: row.id, label: row.name }))}
        custom={customStyle}
        disabled={busy}
        onChange={(id, custom) => {
          setStyleId(id);
          if (custom != null) {
            setCustomStyle(custom);
            patchStudioPrefs({ style: id, customStyle: custom });
          } else patchStudioPrefs({ style: id });
        }}
      />
      <div className="grid min-w-0 gap-2 sm:grid-cols-2">
        <FrameSlot
          label="Start frame"
          slot="start"
          frame={start}
          disabled={!policy.start}
          busy={busy}
          reason={policy.start ? "" : policy.why}
          onFile={(file) => void pick("start", file)}
          onClear={() => setStart(null)}
        />
        <FrameSlot
          label="End frame"
          slot="end"
          frame={end}
          disabled={endOff}
          busy={busy}
          reason={endOff ? policy.why : ""}
          onFile={(file) => void pick("end", file)}
          onClear={() => setEnd(null)}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || !ready}
          onClick={() => void make()}
          className="min-h-11 bg-garnet px-5 text-paper disabled:opacity-40"
        >
          {busy ? "Working…" : "Make Video"}
        </button>
      </div>
      <Advanced>
        <div className="flex flex-wrap items-center gap-x-3 text-sm">
          <div role="radiogroup" aria-label="Frame" className="flex">
            {ASPECTS.map((a) => (
              <button
                key={a}
                type="button"
                role="radio"
                aria-checked={aspect === a}
                onClick={() => setAspect(a)}
                className={radio(aspect === a)}
              >
                {a}
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label="Seconds" className="flex">
            {LENGTHS.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={seconds === s}
                onClick={() => setSeconds(s)}
                className={radio(seconds === s)}
              >
                {s} s
              </button>
            ))}
          </div>
        </div>
        <label className="grid gap-1">
          <span className="text-xs tracking-widest text-gold">PROMPT</span>
          <textarea
            aria-label="Video prompt"
            rows={4}
            value={prompt}
            disabled={busy || over}
            onChange={(event) => {
              setPrompt(event.target.value);
              setEdited(true);
            }}
            className="w-full min-w-0 whitespace-pre-wrap break-words border border-line bg-raised p-2 text-sm leading-relaxed text-ink"
          />
        </label>
        <p className="text-xs text-muted">
          One video, billed by {engine ? provider(engine).name : "your provider"} to your own
          account. The photo stays in this browser until you remove it.
        </p>
      </Advanced>
      {(status || frameNote) && (
        <p role="status" className="text-sm text-muted">
          {frameNote || status}
        </p>
      )}
      {output && <ResultCard output={output} />}
    </div>
  );
}
