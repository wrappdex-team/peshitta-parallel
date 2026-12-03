import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { NoteButton } from "@/components/note-button";
import { SiteHeader } from "@/components/site-header";
import { bookMeta } from "@/data/edition";
import { loadBook } from "@/lib/scripture";
import { usePrefs } from "@/lib/use-prefs";
import { setStudioEnabled, useStudioEnabled, type StudioScope, type StudioVerse } from "@/studio/prefs";

const Workspace = lazy(() => import("@/studio/workspace.tsx"));

function versesOf(rows: { v: number; en?: string; sy?: string }[]): StudioVerse[] {
  return rows.map((row) => ({ v: row.v, en: row.en || "", sy: row.sy || undefined }));
}

function scopeOf(book: string, chapter: number, rows: StudioVerse[], verse = 1): StudioScope {
  const last = rows[rows.length - 1]?.v ?? verse;
  const at = Math.min(Math.max(verse, rows[0]?.v ?? 1), last);
  return { book, bookName: bookMeta(book)?.name ?? book, chapter, verses: rows, from: at, to: at };
}

export const Route = createFileRoute("/studio")({
  loader: async () => {
    const doc = await loadBook("john");
    return { fallback: scopeOf("john", 1, versesOf(doc.chapters[0] ?? [])) };
  },
  head: () => ({
    meta: [
      { title: "AI Studio — Injeel" },
      { name: "description", content: "Make a still, a song or a short film from a verse, on your own AI account or with free services." },
      { name: "robots", content: "noindex, follow" },
    ],
  }),
  component: StudioPage,
});

function StudioPage() {
  const { fallback } = Route.useLoaderData();
  const { prefs } = usePrefs();
  const [scope, setScope] = useState(fallback);
  const enabled = useStudioEnabled();
  const navigate = useNavigate();

  useEffect(() => {
    const last = prefs.last;
    if (!last?.book || (last.book === fallback.book && last.chapter === fallback.chapter)) return;
    if (!bookMeta(last.book)) return;
    void loadBook(last.book)
      .then((doc) => {
        const rows = versesOf(doc.chapters[last.chapter - 1] ?? []);
        if (rows.length) setScope(scopeOf(last.book, last.chapter, rows, last.verse));
      })
      .catch(() => {});
  }, [fallback, prefs.last]);

  return (
    <div className="min-h-app bg-paper text-ink">
      <SiteHeader title="Studio" />
      <main className="mx-auto max-w-3xl px-4 pb-8 sm:px-8">
        <Suspense fallback={<p className="py-6 text-sm text-muted">Opening Studio…</p>}>
          <Workspace
            scope={scope}
            onClose={() => void navigate({ to: "/" })}
            asPage
            leading={
              <>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={`AI Studio ${enabled ? "on" : "off"} in the reader`}
                  className="studio-reader"
                  onClick={() => setStudioEnabled(!enabled)}
                >
                  <span className="studio-switch" data-on={enabled ? "" : undefined} aria-hidden="true" />
                  <span className="studio-reader-label">
                    <span className="max-[319px]:hidden">Reader feather</span>
                    <span className="min-[320px]:hidden">Feather</span>
                  </span>
                </button>
                <NoteButton label="About AI Studio" title="About AI Studio">
                  <p>
                    Studio is open here even when the reader marks are off. Turn them on to show a quiet feather beside each verse. Connect a provider, or free services, to make a still, a song or a short film. Nothing uses INjeel’s accounts.
                  </p>
                </NoteButton>
              </>
            }
          />
        </Suspense>
      </main>
    </div>
  );
}
