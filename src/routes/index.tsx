import { createFileRoute, Link, useRouterState } from "@tanstack/react-router";
import { Bookmark, BookOpen, CloudOff, Feather, Library, Quote, Search } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent, type MouseEvent } from "react";
import { BOOKS, SECTIONS } from "@/data/edition";
import { BookTitle, bookLabel } from "@/components/book-name";
import { BookLinks } from "@/components/book-links";
import { HelpSwitch, InfoMark } from "@/components/info-mark";
import { Modal } from "@/components/modal";
import { SiteHeader, requestSearch } from "@/components/site-header";
import { useAnnotations } from "@/lib/annotations";
import { chapterCountLabel } from "@/lib/chapter-label";
import { summarizeOffline } from "@/lib/offline";
import { bookProgress, testamentProgress, useReadings } from "@/lib/readings";
import { chapterCount } from "@/lib/scripture";
import { SITE_DESCRIPTION, SITE_ORIGIN } from "@/lib/site";
import { ShroudVeil } from "@/components/shroud-veil";
import { shroudEarned, yourReadingNote } from "@/lib/shroud";
import { requestReadingIntro, usePrefs } from "@/lib/use-prefs";
import { useOfflineLibrary } from "@/lib/use-offline";
import { versesIn } from "@/lib/verse-counts";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Injeel — the Peshitta New Testament" },
      { name: "description", content: SITE_DESCRIPTION },
    ],
    links: [{ rel: "canonical", href: `${SITE_ORIGIN}/` }],
  }),
  component: Home,
});

const TILE =
  "ink-row flex min-h-12 min-w-0 flex-col items-start justify-center gap-0.5 px-3 py-2 text-left";

function inkNode(target: EventTarget | null, selector: string) {
  const found = target instanceof Element ? target.closest(selector) : null;
  return found instanceof HTMLElement ? found : null;
}

function pressInk(event: PointerEvent<HTMLElement>) {
  const node = inkNode(event.target, ".ink-row, .ink-link, .ink-icon");
  if (event.type === "pointerdown") {
    if (!node) return;
    const box = node.getBoundingClientRect();
    node.style.setProperty("--ink-x", `${event.clientX - box.left}px`);
    node.style.setProperty("--ink-y", `${event.clientY - box.top}px`);
    node.dataset.pressed = "true";
    return;
  }
  if (event.type === "pointerout") {
    if (!node) return;
    const next = event.relatedTarget;
    if (next instanceof Node && node.contains(next)) return;
    delete node.dataset.pressed;
    return;
  }
  if (node) delete node.dataset.pressed;
  for (const pressed of event.currentTarget.querySelectorAll<HTMLElement>("[data-pressed]"))
    delete pressed.dataset.pressed;
}

function markRowBusy(event: MouseEvent<HTMLElement>) {
  const node = inkNode(event.target, ".ink-row");
  if (node) node.setAttribute("aria-busy", "true");
}

function Home() {
  const { prefs, ready, patch } = usePrefs();
  const { counts, ready: readingsReady } = useReadings();
  const savedCount = useAnnotations().list().length;
  const { rows } = useOfflineLibrary();
  const whole = testamentProgress(counts);
  const earned = readingsReady && shroudEarned(whole);
  const unlocked = prefs.shroud === 1 || earned;
  const shroudOn = unlocked && prefs.shroudOn === true;
  const pending = useRouterState({ select: (state) => state.status === "pending" });
  const [open, setOpen] = useState(false);
  const [showPending, setShowPending] = useState(false);
  const last = prefs.last;
  const lastBook = BOOKS.find((b) => b.id === last?.book);
  const john = BOOKS.find((item) => item.id === "john");
  const returning = Boolean(last && lastBook);
  const readingNote = yourReadingNote(whole);
  const verses = returning && last ? versesIn(last.book, last.chapter) : 0;
  const chapters = returning && last ? chapterCount(last.book) : 0;
  const percent = verses && last ? Math.round((last.verse / verses) * 100) : 0;
  const offlineBooks = summarizeOffline(rows).reduce(
    (sum, language) => sum + language.books.length,
    0,
  );
  const offlineMeta =
    offlineBooks === 0
      ? "Nothing on this device yet"
      : offlineBooks === 1
        ? "1 book on this device"
        : `${offlineBooks} books on this device`;

  useEffect(() => {
    if (!pending) {
      setShowPending(false);
      return;
    }
    const timer = window.setTimeout(() => setShowPending(true), 150);
    return () => window.clearTimeout(timer);
  }, [pending]);

  useEffect(() => {
    if (!ready || !earned || prefs.shroud === 1) return;
    patch({ shroud: 1 });
  }, [ready, earned, prefs.shroud, patch]);

  return (
    <div
      className="home-root min-h-app bg-paper text-ink"
      onPointerDown={pressInk}
      onPointerUp={pressInk}
      onPointerCancel={pressInk}
      onPointerOut={pressInk}
      onClick={markRowBusy}
    >
      {ready && shroudOn ? <ShroudVeil night={prefs.theme === "night"} /> : null}
      <div className="home-face">
        <a
          href="#book-list"
          className="skip-books"
          onClick={(event) => {
            const row = document.querySelector<HTMLElement>("#book-list a");
            if (!row) return;
            event.preventDefault();
            row.focus();
          }}
        >
          Skip to books
        </a>
        <SiteHeader title="Injeel" onBooks={() => setOpen(true)}>
          {showPending ? (
            <div
              role="progressbar"
              aria-label="Opening"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-gold"
            />
          ) : null}
        </SiteHeader>

        <main className="mx-auto max-w-3xl px-5 pb-page pt-3 sm:px-8 lg:max-w-4xl lg:px-12">
          <div className="home-title flex flex-wrap items-center justify-between gap-x-3">
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="font-serif text-2xl font-semibold leading-none tracking-tight min-[280px]:text-3xl min-[360px]:text-4xl">
                Injeel
              </h1>
              <InfoMark id="open" place="flow" />
            </div>
            <p
              className="home-mark font-syriac text-xl leading-none text-syriac min-[280px]:text-2xl min-[360px]:text-3xl"
              lang="syr"
              dir="rtl"
            >
              ܐܘܢܓܠܝܘܢ
            </p>
          </div>
          <p className="mt-1 font-serif text-lg leading-tight text-garnet min-[360px]:text-xl">
            The words of Y'shua, kept.
          </p>

          <div className="continue-slot mt-4">
            {ready ? (
              <Link
                to="/read/$book/$chapter"
                params={{ book: last?.book ?? "john", chapter: String(last?.chapter ?? 1) }}
                hash={last?.verse ? `v-${last.verse}` : undefined}
                aria-label={bookLabel(
                  returning && lastBook ? `Continue ${lastBook.name}` : "Open John",
                  (lastBook ?? john)?.say ?? "Yochanan",
                  returning && last ? `${last.chapter}:${last.verse}` : "1",
                )}
                className={`continue-card ink-row block border border-line px-3 py-2${returning && last && lastBook ? "" : " continue-begin"}`}
              >
                {returning && last && lastBook ? (
                  <>
                    <span className="flex min-w-0 items-baseline gap-x-2">
                      <span className="shrink-0 text-xs text-gold">Continue</span>
                      <span className="shrink-0 font-serif tabular-nums">
                        {last.chapter}:{last.verse}
                      </span>
                      <span className="min-w-0 truncate text-xs text-muted">
                        verse {last.verse} of {verses} · chapter {last.chapter} of {chapters}
                      </span>
                    </span>
                    <BookTitle
                      name={lastBook.name}
                      say={lastBook.say}
                      sy={lastBook.sy}
                      nameClass="font-serif text-base"
                      syClass="text-xl"
                    />
                    <div
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={percent}
                      aria-label="Through this chapter"
                      className="mt-1 h-0.5 bg-line"
                    >
                      <div className="h-full bg-garnet" style={{ width: `${percent}%` }} />
                    </div>
                  </>
                ) : (
                  <span className="block font-serif text-base leading-snug">
                    Begin with John · {john?.say ?? "Yochanan"} · {chapterCount("john")} chapters
                  </span>
                )}
              </Link>
            ) : null}
          </div>

          <nav className="home-quick mt-1" aria-label="Quick">
            <button
              type="button"
              className="ink-link min-h-11 text-garnet"
              onClick={() => requestSearch()}
            >
              Search
            </button>
            <Link to="/saved" className="ink-link inline-flex min-h-11 items-center text-garnet">
              Saved
            </Link>
          </nav>

          {SECTIONS.map((section) => (
            <section
              key={section}
              id={section === "Gospels" ? "book-list" : undefined}
              className={section === "Gospels" ? "mt-5" : "mt-10"}
            >
              <h2 className="text-xs tracking-widest text-gold">{section.toUpperCase()}</h2>
              <ul className="mt-2 border-t border-line">
                {BOOKS.filter((b) => b.section === section).map((book) => (
                  <li key={book.id} className="border-b border-line">
                    <Link
                      to="/read/$book/$chapter"
                      params={{
                        book: book.id,
                        chapter: last?.book === book.id ? String(last.chapter) : "1",
                      }}
                      hash={
                        last?.book === book.id && last.verse > 1 ? `v-${last.verse}` : undefined
                      }
                      aria-label={bookLabel(
                        book.name,
                        book.say,
                        `${readingsReady ? bookCaption(book.id, counts) : chapterCountLabel(chapterCount(book.id))}${book.later ? ", later Syriac" : ""}`,
                      )}
                      className="ink-row block min-h-14 py-2"
                    >
                      <span className="block min-w-0">
                        <BookTitle
                          name={book.name}
                          say={book.say}
                          sy={book.sy}
                          nameClass="font-serif text-lg"
                          syClass="text-2xl"
                        />
                        <span className="block text-sm text-muted">
                          {readingsReady
                            ? bookCaption(book.id, counts)
                            : chapterCountLabel(chapterCount(book.id))}
                          {book.later ? " · later Syriac" : ""}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <nav data-study="" className="mt-10" aria-label="Study">
            <button
              type="button"
              className={TILE}
              aria-keyshortcuts="/ Control+K"
              onClick={() => requestSearch()}
            >
              <Search className="size-4 text-garnet" aria-hidden />
              <span className="font-serif text-sm leading-tight">Search</span>
              <span className="text-xs leading-snug text-muted">Find a verse or word</span>
            </button>
            <Link to="/saved" className={TILE}>
              <Bookmark className="size-4 text-garnet" aria-hidden />
              <span className="font-serif text-sm leading-tight">Saved</span>
              <span className="text-xs leading-snug text-muted">
                {savedCount ? `${savedCount} saved` : "Nothing saved yet"}
              </span>
            </Link>
            <Link to="/words" className={TILE}>
              <Quote className="size-4 text-garnet" aria-hidden />
              <span className="font-serif text-sm leading-tight">Words of Y'shua</span>
              <span className="text-xs leading-snug text-muted">In red</span>
            </Link>
            <Link to="/names" preload="intent" className={TILE}>
              <BookOpen className="size-4 text-garnet" aria-hidden />
              <span className="font-serif text-sm leading-tight">Names</span>
              <span className="text-xs leading-snug text-muted">People and places</span>
            </Link>
            <Link to="/seal" className={TILE}>
              <Library className="size-4 text-garnet" aria-hidden />
              <span className="font-serif text-sm leading-tight">Your reading</span>
              <span className="text-xs leading-snug text-muted">{readingNote}</span>
            </Link>
            <Link to="/offline" className={TILE}>
              <CloudOff className="size-4 text-garnet" aria-hidden />
              <span className="font-serif text-sm leading-tight">Offline</span>
              <span className="text-xs leading-snug text-muted">{offlineMeta}</span>
            </Link>
            <Link to="/studio" data-studio-entry="home" className={TILE}>
              <Feather className="size-4 text-garnet" aria-hidden />
              <span className="font-serif text-sm leading-tight">AI Studio</span>
              <span className="text-xs leading-snug text-muted">From a verse</span>
            </Link>
          </nav>

          <ShroudTheme
            ready={ready}
            readingsReady={readingsReady}
            unlocked={unlocked}
            on={shroudOn}
            touched={whole.touched}
            chapters={whole.chapters}
            onToggle={() => patch({ shroudOn: !shroudOn })}
          />

          <footer className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <Link to="/study" className="ink-link inline-flex min-h-11 items-center text-muted">
              About this Injeel
            </Link>
            <Link to="/privacy" className="ink-link inline-flex min-h-11 items-center text-muted">
              Privacy
            </Link>
            <InstallButton />
          </footer>
        </main>

        {open ? <BookDrawer onClose={() => setOpen(false)} place={last} /> : null}
      </div>
    </div>
  );
}

function ShroudTheme({
  ready,
  readingsReady,
  unlocked,
  on,
  touched,
  chapters,
  onToggle,
}: {
  ready: boolean;
  readingsReady: boolean;
  unlocked: boolean;
  on: boolean;
  touched: number;
  chapters: number;
  onToggle: () => void;
}) {
  if (!ready) return null;
  if (unlocked) {
    return (
      <div
        className="mt-8 flex min-h-11 items-center justify-between gap-3 border-t border-line pt-3"
        data-shroud={on ? "on" : "off"}
      >
        <p className="font-serif text-sm">Shroud theme</p>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Shroud theme"
          className="inline-flex min-h-11 items-center gap-2"
          onClick={onToggle}
        >
          <span className="studio-switch" data-on={on ? "" : undefined} aria-hidden="true" />
          <span className="text-sm text-garnet">{on ? "On" : "Off"}</span>
        </button>
      </div>
    );
  }
  if (!readingsReady) return null;
  return (
    <p className="mt-8 text-center text-xs text-muted" data-shroud="locked">
      Read every book to unlock the Shroud theme
      <span className="mt-1 block">
        {touched} of {chapters} chapters
      </span>
    </p>
  );
}

type InstallPrompt = Event & { prompt: () => Promise<void> };

function bookCaption(id: string, counts: Parameters<typeof bookProgress>[0]) {
  const progress = bookProgress(counts, id);
  if (progress.times > 0 && progress.ahead === 0) {
    return `read ${progress.times === 1 ? "once" : progress.times === 2 ? "twice" : `${progress.times} times`}`;
  }
  if (progress.times > 0) {
    return `read ${progress.times === 1 ? "once" : progress.times === 2 ? "twice" : `${progress.times} times`} · chapter ${progress.open} still open`;
  }
  if (progress.ahead > 0)
    return `${progress.ahead} of ${progress.of} · chapter ${progress.open} still open`;
  return chapterCountLabel(progress.of);
}

function InstallButton() {
  const prompt = useRef<InstallPrompt | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(display-mode: standalone)").matches) return;
    function onPrompt(event: Event) {
      event.preventDefault();
      prompt.current = event as InstallPrompt;
      setReady(true);
    }
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!ready) return null;
  return (
    <button
      type="button"
      className="ink-link min-h-11 text-garnet"
      onClick={() => {
        void prompt.current?.prompt();
        setReady(false);
      }}
    >
      Install
    </button>
  );
}

function BookDrawer({
  onClose,
  place,
}: {
  onClose: () => void;
  place?: { book: string; chapter: number; verse: number };
}) {
  const stored = BOOKS.some((book) => book.id === place?.book);
  return (
    <Modal
      label="New Testament"
      labelledBy="book-drawer-title"
      announce
      className="book-scrim fixed inset-0 z-30 flex"
      onClose={onClose}
    >
      <nav
        className="book-drawer"
        onClick={(event) => event.stopPropagation()}
        aria-label="Books of the New Testament"
      >
        <div className="book-drawer-bar">
          <h2 id="book-drawer-title" className="font-serif text-lg">
            New Testament
          </h2>
          <button
            type="button"
            className="inline-flex size-11 items-center justify-center text-sm text-garnet"
            data-modal-initial={stored ? undefined : true}
            onClick={onClose}
          >
            Close
          </button>
        </div>
        <button
          type="button"
          className="mb-2 flex min-h-11 w-full items-center text-left text-garnet"
          onClick={() => {
            onClose();
            requestReadingIntro();
          }}
        >
          Choose how you read
        </button>
        <HelpSwitch />
        {SECTIONS.map((section) => (
          <div key={section} className="mb-2">
            <p className="text-xs text-gold">{section}</p>
            {BOOKS.filter((b) => b.section === section).map((book) => {
              const current = place?.book === book.id;
              return (
                <Link
                  key={book.id}
                  to="/read/$book/$chapter"
                  params={{ book: book.id, chapter: current ? String(place?.chapter ?? 1) : "1" }}
                  hash={current && place && place.verse > 1 ? `v-${place.verse}` : undefined}
                  onClick={onClose}
                  aria-label={bookLabel(book.name, book.say)}
                  aria-current={current ? "true" : undefined}
                  data-modal-initial={current ? true : undefined}
                  className="ink-row block min-h-11 border-b border-line py-0.5"
                >
                  <BookTitle name={book.name} say={book.say} sy={book.sy} nameClass="font-serif" />
                </Link>
              );
            })}
          </div>
        ))}
        <BookLinks onDone={onClose} />
      </nav>
    </Modal>
  );
}
