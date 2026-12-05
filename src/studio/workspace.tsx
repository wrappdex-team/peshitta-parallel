import { Modal } from "@/components/modal";
import { NoteButton } from "@/components/note-button";
import { BookOpenText, Camera, ChevronRight, Film, Images, Mic } from "lucide-react";
import { useState, type ReactNode } from "react";
import { CAPABILITIES, provider, type Capability } from "./catalog.ts";
import { ConnectionsPanel } from "./connections-panel.tsx";
import { PassagePicker } from "./passage.tsx";
import { patchStudioPrefs, readStudioPrefs, scopeRef, scopeVerses, type StudioScope } from "./prefs.ts";
import { VIDEO_VERSE_CAP } from "./prompt.ts";
import { useConnections } from "./use-connections.ts";
import type { Output } from "./result.tsx";
import { StillPanel } from "./still-panel.tsx";
import { SongPanel } from "./song-panel.tsx";
import { FilmPanel } from "./film-panel.tsx";
import { SermonPanel } from "./sermon-panel.tsx";
import { saveWork } from "./gallery.ts";
import { GalleryPanel } from "./gallery-panel.tsx";

export type Tab = "still" | "song" | "film" | "sermon";
const TABS: { id: Tab; label: string; icon: typeof Camera }[] = [
  { id: "still", label: "Still", icon: Camera },
  { id: "song", label: "Voice", icon: Mic },
  { id: "film", label: "Video", icon: Film },
  { id: "sermon", label: "Sermon", icon: BookOpenText },
];

export type PanelProps = { scope: StudioScope; keys: ReturnType<typeof useConnections>["keys"]; onConnect: () => void; onMade?: (output: Output) => void };

/** Which connected account a tab will use. Connecting itself lives on step 1. */
export function Engine({ cap, keys }: { cap: Capability; keys: PanelProps["keys"]; onConnect?: () => void }) {
  const able = (Object.keys(keys) as (keyof typeof keys)[]).filter((id) => provider(id).caps[cap]?.length);
  const label = CAPABILITIES.find((row) => row.id === cap)?.label.toLowerCase();
  if (!able.length) return <p className="studio-hint">None of your connections makes a {label} yet.</p>;
  const first = provider(able[0]);
  return <p className="text-sm text-muted">Uses {first.name} · {first.caps[cap]?.[0]?.label}</p>;
}

/** Filled by the Still, Voice, Video and Sermon panels. */
const PANELS: Partial<Record<Tab, (props: PanelProps) => ReactNode>> = { still: (props) => <StillPanel {...props} />, song: (props) => <SongPanel {...props} />, film: (props) => <FilmPanel {...props} />, sermon: (props) => <SermonPanel {...props} /> };

export default function Workspace({ scope: initial, onClose, asPage, leading }: { scope: StudioScope; onClose: () => void; asPage?: boolean; leading?: ReactNode }) {
  const [scope, setScope] = useState(initial);
  const saved = readStudioPrefs().tab;
  const [tab, setTab] = useState<Tab>(saved === "song" || saved === "film" || saved === "sermon" ? saved : "still");
  const [view, setView] = useState<"make" | "connections" | "gallery">("make");
  const [kept, setKept] = useState("");
  const { keys, refresh } = useConnections();
  const verses = scopeVerses(scope);
  const connected = (Object.keys(keys) as (keyof typeof keys)[]).map((id) => provider(id).name);
  const choose = (next: Tab) => {
    setTab(next);
    patchStudioPrefs({ tab: next });
  };
  const onMade = (output: Output) => {
    void saveWork(output).then((ok) => setKept(ok ? "Kept in your gallery on this device." : "This browser would not keep it; use Download."));
  };
  const props: PanelProps = { scope, keys, onConnect: () => setView("connections"), onMade };
  const Panel = PANELS[tab];

  const body = (
      <section className={asPage ? "studio flex w-full min-w-0 flex-col bg-paper" : "studio flex h-full w-full max-w-3xl flex-col border-line bg-paper sm:h-auto sm:max-h-sheet sm:border"} onClick={asPage ? undefined : (event) => event.stopPropagation()} data-studio-page={asPage ? "" : undefined}>
        <header className={`studio-bar ${asPage ? "" : "px-4 pt-safe"}`}>
          <div className="studio-leading">{leading}</div>
          <div className="studio-tools">
            <button type="button" aria-label={view === "gallery" ? "Back to making" : "Gallery"} aria-pressed={view === "gallery"} className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1 px-1 text-sm ${view === "gallery" ? "text-garnet" : "text-muted"}`} onClick={() => setView(view === "gallery" ? "make" : "gallery")}>
              <Images className="size-5 sm:size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Gallery</span>
            </button>
            {view === "connections" ? <button type="button" aria-pressed="true" className="min-h-11 px-2 text-sm text-garnet" onClick={() => setView("make")}>Done</button> : null}
            {asPage ? null : <button type="button" className="min-h-11 px-2 text-garnet" onClick={onClose}>Close</button>}
          </div>
        </header>
        <div className={`studio-body min-w-0 flex-1 overflow-y-auto ${asPage ? "" : "px-4 pb-safe"}`}>
          {view === "connections" ? (
            <ConnectionsPanel keys={keys} refresh={refresh} />
          ) : view === "gallery" ? (
            <GalleryPanel />
          ) : (
            <div className="studio-layout">
              <ol className="studio-steps">
                <li className="min-w-0">
                  <button type="button" className="studio-step" data-complete={connected.length > 0 ? "" : undefined} onClick={() => setView("connections")}>
                    <span className="studio-index" data-complete={connected.length > 0 ? "" : undefined} aria-hidden="true">1</span>
                    <span className="studio-step-text">
                      <span className="studio-step-title">Connect an API</span>
                      {connected.length > 0 && <span className="studio-step-meta">{connected.join(" · ")}</span>}
                    </span>
                    <ChevronRight className="studio-step-go" aria-hidden="true" />
                  </button>
                </li>
                <li className="min-w-0">
                  <p className="studio-kicker">
                    <span className="studio-index" aria-hidden="true">2</span>
                    <span>Select a verse</span>
                  </p>
                  <h2 className="studio-ref" data-studio-ref="">{scopeRef(scope)}</h2>
                  <blockquote className="studio-passage line-clamp-4" data-studio-passage="">
                    {verses.map((verse) => verse.en).join(" ")}
                  </blockquote>
                  <PassagePicker scope={scope} onChange={setScope} cap={tab === "film" ? VIDEO_VERSE_CAP : undefined} />
                </li>
              </ol>
              <div className="studio-mode-row">
                <div role="tablist" aria-label="Make" className="studio-modes">
                  {TABS.map((row) => {
                    const Icon = row.icon;
                    return (
                      <button key={row.id} type="button" role="tab" aria-selected={tab === row.id} onClick={() => choose(row.id)} className="studio-mode">
                        <Icon className="studio-mode-icon" aria-hidden="true" />
                        <span>{row.label}</span>
                      </button>
                    );
                  })}
                </div>
                <NoteButton label="How works are labelled" title="How works are labelled">
                  <p>Everything made here is labelled AI-generated, with the provider, model and verse. It is never reviewed by INjeel and is not made directly from the Syriac.</p>
                </NoteButton>
              </div>
              <div role="tabpanel" className="studio-panel">
                {Panel ? Panel(props) : null}
                {kept && <p role="status" className="mt-2 text-sm text-muted">{kept}</p>}
              </div>
            </div>
          )}
        </div>
      </section>
  );
  if (asPage) return body;
  return (
    <Modal label="Studio" className="fixed inset-0 z-40 flex items-stretch justify-center bg-scrim sm:items-center" onClose={onClose}>
      {body}
    </Modal>
  );
}
