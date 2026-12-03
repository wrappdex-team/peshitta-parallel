import { useId, useState, type ReactNode } from "react";
import { Modal } from "@/components/modal";

/** A manuscript info mark. The note is a real dialog: Escape, scrim tap, and Close all dismiss it. */
export function NoteButton({ label, title, children }: { label: string; title: string; children: ReactNode }) {
  const titleId = useId();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className="note-mark" aria-expanded={open} aria-haspopup="dialog" aria-label={label} onClick={() => setOpen(true)}>
        <span className="note-mark-glyph" aria-hidden="true">i</span>
      </button>
      {open ? (
        <Modal label={title} labelledBy={titleId} announce className="note-scrim fixed inset-0 z-50" onClose={() => setOpen(false)}>
          <div className="note-card">
            <div className="note-card-bar">
              <h2 id={titleId}>{title}</h2>
              <button type="button" className="note-close" data-modal-initial onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
            <div className="note-card-body">{children}</div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
