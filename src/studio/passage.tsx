import { BOOKS } from "@/data/edition";
import { chapterCount, loadBook } from "@/lib/scripture";
import { useEffect, useRef, useState } from "react";
import { rangeAllowed, rangeCount, scopeFromChapter, versesOf } from "./passage.ts";
import type { StudioScope } from "./prefs.ts";

async function loadScope(
  book: string,
  chapter: number,
  from?: number,
  to?: number,
): Promise<StudioScope> {
  const id = BOOKS.some((row) => row.id === book) ? book : "matthew";
  const max = chapterCount(id) || 1;
  const n = Math.min(Math.max(chapter, 1), max);
  const doc = await loadBook(id);
  return scopeFromChapter(id, n, versesOf(doc.chapters[n - 1] ?? []), from, to);
}

const select =
  "min-h-11 w-full min-w-0 max-w-full border border-line bg-raised px-1.5 text-base text-ink";

/** Book, then chapter, then a from–to verse range. A single verse is from = to. */
export function PassagePicker({
  scope,
  onChange,
  cap,
}: {
  scope: StudioScope;
  onChange: (next: StudioScope) => void;
  cap?: number;
}) {
  const [pending, setPending] = useState(false);
  const [hint, setHint] = useState("");
  const token = useRef(0);
  const chapters = chapterCount(scope.book) || 1;
  const numbers = scope.verses.map((verse) => verse.v);
  const from = numbers.includes(scope.from) ? scope.from : (numbers[0] ?? 1);
  const to = Math.max(scope.to, from);
  const count = rangeCount(numbers, from, to);
  const over = cap != null && count > cap;

  useEffect(() => {
    setHint("");
  }, [cap, scope.book, scope.chapter]);

  async function move(book: string, chapter: number, start?: number, end?: number) {
    const n = ++token.current;
    setPending(true);
    try {
      const next = await loadScope(book, chapter, start, end);
      if (token.current === n) onChange(next);
    } catch {
      /* Leave the current passage in place if the book cannot be loaded. */
    } finally {
      if (token.current === n) setPending(false);
    }
  }

  function apply(start: number, end: number) {
    const nextTo = Math.max(start, end);
    if (!rangeAllowed(numbers, start, nextTo, cap)) {
      setHint(cap ? `Video holds ${cap} verses.` : "");
      return;
    }
    setHint("");
    onChange({ ...scope, from: start, to: nextTo });
  }

  const note = over
    ? `Shorten this range. Video holds ${cap} verses.`
    : hint || (cap != null && count >= cap ? `Video holds ${cap}.` : "");

  return (
    <div
      className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 text-xs tracking-wide text-muted sm:grid-cols-4"
      aria-label="Passage"
    >
      {cap != null && (
        <p
          className="col-span-2 m-0 flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 sm:col-span-4"
          data-studio-verse-count=""
          aria-live="polite"
        >
          <span className={over ? "text-garnet" : "text-ink"}>
            {count}/{cap}
          </span>
          {note && <span className="min-w-0 text-muted">{note}</span>}
        </p>
      )}
      <label className="grid min-w-0 max-[359px]:col-span-2">
        Book
        <select
          aria-label="Book"
          disabled={pending}
          className={select}
          value={scope.book}
          onChange={(event) => void move(event.target.value, 1)}
        >
          {BOOKS.map((book) => (
            <option key={book.id} value={book.id}>
              {book.name}
            </option>
          ))}
        </select>
      </label>
      <label className="grid min-w-0">
        Chapter
        <select
          aria-label="Chapter"
          disabled={pending}
          className={select}
          value={scope.chapter}
          onChange={(event) => void move(scope.book, Number(event.target.value))}
        >
          {Array.from({ length: chapters }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <label className="grid min-w-0">
        From
        <select
          aria-label="From"
          disabled={pending}
          className={select}
          value={from}
          onChange={(event) => apply(Number(event.target.value), to)}
        >
          {numbers.map((n) => (
            <option
              key={n}
              value={n}
              disabled={n !== from && !rangeAllowed(numbers, n, Math.max(n, to), cap)}
            >
              {n}
            </option>
          ))}
        </select>
      </label>
      <label className="grid min-w-0">
        To
        <select
          aria-label="To"
          disabled={pending}
          className={select}
          value={to}
          onChange={(event) => apply(from, Number(event.target.value))}
        >
          {numbers
            .filter((n) => n >= from)
            .map((n) => (
              <option key={n} value={n} disabled={n !== to && !rangeAllowed(numbers, from, n, cap)}>
                {n}
              </option>
            ))}
        </select>
      </label>
    </div>
  );
}
