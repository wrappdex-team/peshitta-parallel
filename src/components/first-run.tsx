import { useEffect, useState } from "react";
import { Modal } from "@/components/modal";
import { LANGS, languageFromPhone, type LangId } from "@/lib/languages";
import {
  currentInstallGuide,
  isRunningStandalone,
  runInstallPrompt,
  type InstallGuide,
} from "@/lib/install-prompt";
import { subscribeReadingIntro, usePrefs, type Face } from "@/lib/use-prefs";

const COPY =
  "INjeel sets the Syriac Aramaic of the Peshitta beside a reading in your language. Choose how you would like to read. You can change this any time under Reading.";

const INSTALL_ASK = "Would you like to install INjeel as an app?";
const READING_ASK = "How would you like to read?";

type Phase = "ask" | "hint" | "installed" | "setup";

function htmlLang(id: LangId) {
  return id === "aii" ? "syr" : id;
}

function Choice({
  name,
  checked,
  onChange,
  label,
  lang,
  dir,
  initial,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  label: string;
  lang?: string;
  dir?: "ltr" | "rtl";
  initial?: boolean;
}) {
  return (
    <label className="relative flex min-h-11 min-w-0 items-center gap-2 px-2">
      <input
        type="radio"
        name={name}
        className="first-run-choice absolute inset-0 m-0 h-full w-full cursor-pointer appearance-none opacity-0"
        checked={checked}
        data-modal-initial={initial ? true : undefined}
        onChange={onChange}
      />
      <span
        aria-hidden
        className={`grid size-5 shrink-0 place-items-center border text-sm leading-none ${checked ? "border-garnet bg-garnet text-paper" : "border-line bg-paper text-transparent"}`}
      >
        ✓
      </span>
      <span className="min-w-0 break-words text-sm leading-tight" lang={lang} dir={dir}>
        {label}
      </span>
    </label>
  );
}

function phaseTitle(phase: Phase, guide: InstallGuide) {
  if (phase === "ask") return INSTALL_ASK;
  if (phase === "hint") return guide.title;
  if (phase === "installed") return "INjeel is already installed";
  return READING_ASK;
}

function phaseCopy(phase: Phase) {
  if (phase === "ask") return "The same reader, on your home screen. Nothing more is collected.";
  if (phase === "installed") return "This device is already opening INjeel as an app.";
  if (phase === "setup") return COPY;
  return "";
}

/** First visit, and again from Books or Reading. The card stays until the visitor answers. */
export function FirstRunIntro() {
  const { prefs, patch, ready, introduced } = usePrefs();
  const [manual, setManual] = useState(false);
  const [face, setFace] = useState<Face>("tr");
  const [lang, setLang] = useState<LangId>("en");
  const [phaseOverride, setPhaseOverride] = useState<Phase | null>(null);
  const [busy, setBusy] = useState(false);
  const open = ready && (manual || !introduced);
  const readingAgain = manual && introduced;

  useEffect(() => subscribeReadingIntro(() => setManual(true)), []);

  useEffect(() => {
    if (!open) {
      setPhaseOverride(null);
      setBusy(false);
      return;
    }
    if (manual && introduced) {
      setFace(prefs.face === "both" ? "both" : "tr");
      setLang(prefs.lang);
      return;
    }
    setFace("tr");
    const tags = navigator.languages?.length ? navigator.languages : [navigator.language];
    setLang(languageFromPhone(tags));
  }, [open, manual, introduced, prefs.face, prefs.lang]);

  useEffect(() => {
    if (!open) return;
    const root = document.querySelector("[data-first-run-card]");
    root?.querySelector<HTMLElement>("[data-modal-initial]")?.focus({ preventScroll: true });
  }, [open, phaseOverride]);

  useEffect(() => {
    if (!open) return;
    return () => {
      if (document.querySelector("dialog[open]")) return;
      const main = document.querySelector("main");
      if (!(main instanceof HTMLElement)) return;
      if (!main.hasAttribute("tabindex")) main.tabIndex = -1;
      main.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  const phase: Phase = readingAgain
    ? "setup"
    : (phaseOverride ?? (isRunningStandalone() ? "installed" : "ask"));
  const guide = currentInstallGuide();
  const title = phaseTitle(phase, guide);
  const copy = phaseCopy(phase);

  function start() {
    patch({ face, lang, intro: 1 });
    setManual(false);
  }

  function quick() {
    patch({ face: "tr", lang: "en", intro: 1 });
    setManual(false);
  }

  /** A reopened card must not rewrite a saved reading. First visit still takes Quick start. */
  function dismiss() {
    if (manual && introduced) {
      setManual(false);
      return;
    }
    quick();
  }

  async function onYes() {
    if (busy) return;
    if (isRunningStandalone()) {
      setPhaseOverride("installed");
      return;
    }
    setBusy(true);
    try {
      const outcome = await runInstallPrompt();
      setPhaseOverride(outcome === "unavailable" ? "hint" : "setup");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      label={title}
      announce
      className="first-run-scrim fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-scrim"
      onClose={dismiss}
    >
      <div
        data-first-run-card
        data-first-run-step={phase}
        className="first-run-card flex w-full min-w-0 max-w-[28rem] flex-col overflow-hidden border border-line bg-paper font-serif text-ink"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="first-run-top shrink-0 px-4 pt-5">
          {readingAgain ? null : (
            <p className="first-run-kicker text-xs tracking-widest text-gold">
              {phase === "setup" ? "STEP 2 OF 2" : "STEP 1 OF 2"}
            </p>
          )}
          <h2 className="text-balance text-xl leading-tight">{title}</h2>
          {copy ? <p className="first-run-lead mt-2 text-base leading-snug">{copy}</p> : null}
          {phase === "setup" ? (
            <fieldset className="mt-3 min-w-0">
              <legend className="text-xs tracking-widest text-gold">PAGE</legend>
              <div className="mt-1" role="radiogroup" aria-label="Page">
                <Choice
                  name="read-face"
                  checked={face === "both"}
                  onChange={() => setFace("both")}
                  label="Syriac side by side"
                  initial={face === "both"}
                />
                <Choice
                  name="read-face"
                  checked={face === "tr"}
                  onChange={() => setFace("tr")}
                  label="One language only"
                  initial={face === "tr"}
                />
              </div>
            </fieldset>
          ) : null}
        </div>

        {phase === "hint" ? (
          <div className="first-run-langs-wrap min-h-0 px-4 pb-2">
            <ol className="first-run-steps" aria-label={guide.title}>
              {guide.steps.map((step, index) => (
                <li key={step}>
                  <span className="first-run-num" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className="min-w-0 break-words">{step}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        {phase === "setup" ? (
          <div className="first-run-langs-wrap min-h-0 px-4 pb-2">
            <fieldset className="min-w-0">
              <legend className="text-xs tracking-widest text-gold">LANGUAGE</legend>
              <div className="first-run-langs mt-1" role="radiogroup" aria-label="Language">
                {LANGS.map((item) => (
                  <Choice
                    key={item.id}
                    name="read-lang"
                    checked={lang === item.id}
                    onChange={() => setLang(item.id)}
                    label={item.label}
                    lang={htmlLang(item.id)}
                    dir={item.dir}
                  />
                ))}
              </div>
            </fieldset>
          </div>
        ) : null}

        <div className="first-run-footer flex min-w-0 flex-col gap-2 border-t border-line bg-paper px-4 py-3">
          {phase === "ask" ? (
            <div className="flex min-w-0 items-stretch gap-2" role="group" aria-label={INSTALL_ASK}>
              <button
                type="button"
                className="min-h-11 min-w-0 flex-1 bg-garnet px-3 text-paper disabled:opacity-40"
                data-modal-initial
                disabled={busy}
                onClick={() => void onYes()}
              >
                Yes
              </button>
              <button
                type="button"
                className="min-h-11 min-w-0 flex-1 border border-line bg-paper px-3 text-ink disabled:opacity-40"
                disabled={busy}
                onClick={() => setPhaseOverride("setup")}
              >
                No
              </button>
            </div>
          ) : null}

          {phase === "hint" || phase === "installed" ? (
            <button
              type="button"
              className="min-h-11 w-full bg-garnet px-3 text-paper"
              data-modal-initial
              onClick={() => setPhaseOverride("setup")}
            >
              Continue to setup
            </button>
          ) : null}

          {phase === "hint" ? (
            <button
              type="button"
              className="min-h-11 w-full border border-line bg-paper px-3 text-ink"
              onClick={() => setPhaseOverride("ask")}
            >
              Back
            </button>
          ) : null}

          {phase === "setup" ? (
            <>
              <div className="flex min-w-0 items-stretch gap-2">
                {readingAgain ? (
                  <button
                    type="button"
                    className="min-h-11 min-w-11 shrink-0 border border-line bg-paper px-3 text-ink"
                    onClick={dismiss}
                  >
                    Cancel
                  </button>
                ) : (
                  <button
                    type="button"
                    className="min-h-11 min-w-11 shrink-0 border border-line bg-paper px-3 text-ink"
                    onClick={() => setPhaseOverride("ask")}
                  >
                    Back
                  </button>
                )}
                <button
                  type="button"
                  className="min-h-11 min-w-0 flex-1 bg-garnet px-3 text-paper"
                  onClick={start}
                >
                  Start reading
                </button>
              </div>
              <button
                type="button"
                className="min-h-11 w-full border border-line bg-paper px-3 text-ink"
                onClick={quick}
              >
                Quick start (English)
              </button>
            </>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
