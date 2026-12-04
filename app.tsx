// bb-plugin-thread-notes — frontend.
//
// A single fixed tab in each thread's right side panel: one live-markdown
// note per thread, saved as you type. Nothing else is registered: no header
// buttons, message actions, composer entries, or overlays.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  definePluginApp,
  experimental_Icon as Icon,
  useRealtime,
  useRpc,
  type ExperimentalThreadTabProps,
} from "@get-bb/plugin-sdk/app";
import type { NotesChanged, rpcContract } from "./server";
import { MarkdownEditor, type MarkdownEditorHandle } from "@/lib/editor";

/** Must match NOTES_CHANGED in server.ts (type-only import keeps zod out of the bundle). */
const NOTES_CHANGED = "notes-changed";

const PLACEHOLDER = "Jot down markdown notes for this thread. Start a line with - [ ] to add a todo.";

type Loaded = { threadId: string; body: string; version: number };

function isNotesChanged(value: unknown): value is NotesChanged {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.threadId === "string" && typeof v.origin === "string";
}

const IS_MAC =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** Renders a shortcut like "Mod-Shift-l" as ⌘⇧L on a Mac and Ctrl+Shift+L elsewhere. */
function keys(spec: string): string {
  const parts = spec.split("-");
  const mac: Record<string, string> = { Mod: "⌘", Shift: "⇧", Enter: "↩", Tab: "⇥" };
  const pc: Record<string, string> = { Mod: "Ctrl" };
  if (IS_MAC) return parts.map((p) => mac[p] ?? p.toUpperCase()).join("");
  return parts.map((p) => pc[p] ?? (p.length === 1 ? p.toUpperCase() : p)).join("+");
}

const SHORTCUTS: ReadonlyArray<[string, string]> = [
  ["Mod-Shift-l", "Checklist"],
  ["Mod-Enter", "Tick or untick the todo"],
  ["Mod-b", "Bold"],
  ["Mod-i", "Italic"],
  ["Mod-Shift-x", "Strikethrough"],
  ["Mod-Shift-k", "Link"],
  ["Tab", "Indent"],
  ["Shift-Tab", "Outdent"],
];

const MARKDOWN: ReadonlyArray<[string, string]> = [
  ["# ", "Heading, ## for smaller"],
  ["- ", "Bullet list"],
  ["1. ", "Numbered list"],
  ["- [ ] ", "Todo, click the box to tick it"],
  ["`code`", "Inline code"],
  ["> ", "Quote"],
];

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="inline-block min-w-6 whitespace-nowrap rounded border border-border bg-muted px-1.5 py-0.5 text-center font-sans text-sm leading-none text-foreground">
      {children}
    </kbd>
  );
}

/** The "?" button at the right of the header, opening a small shortcuts card. */
function ShortcutsHelp() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (rootRef.current !== null && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div ref={rootRef}>
      <button
        type="button"
        aria-label="Keyboard shortcuts"
        aria-expanded={open}
        title="Keyboard shortcuts"
        onClick={() => setOpen((value) => !value)}
        className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <Icon name="CircleQuestion" className="size-3.5" aria-hidden />
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label="Keyboard shortcuts"
          className="absolute right-1.5 top-full z-20 mt-1 w-72 max-w-[calc(100%-0.75rem)] rounded-lg border border-border bg-popover p-3 text-xs text-popover-foreground shadow-md"
        >
          <p className="mb-1.5 font-medium">Shortcuts</p>
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2">
            {SHORTCUTS.map(([spec, label]) => (
              <Fragment key={spec}>
                <dt>
                  <Kbd>{keys(spec)}</Kbd>
                </dt>
                <dd className="text-muted-foreground">{label}</dd>
              </Fragment>
            ))}
          </dl>
          <p className="mb-1.5 mt-3 font-medium">Markdown</p>
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2">
            {MARKDOWN.map(([syntax, label]) => (
              <Fragment key={syntax}>
                <dt>
                  <Kbd>{syntax.trimEnd()}</Kbd>
                </dt>
                <dd className="text-muted-foreground">{label}</dd>
              </Fragment>
            ))}
          </dl>
          <p className="mt-3 text-muted-foreground">
            Enter continues a list or todo list. Notes save as you type.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function NotesTab({ threadId }: ExperimentalThreadTabProps) {
  const rpc = useRpc<typeof rpcContract>();
  const [origin] = useState(() => Math.random().toString(36).slice(2, 12));
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<MarkdownEditorHandle | null>(null);

  const load = useCallback(
    (bumpVersion: boolean) => {
      rpc.call("notes_get", { threadId }).then(
        (notes) => {
          setError(null);
          setLoaded((prev) => ({
            threadId,
            body: notes.body,
            version:
              prev !== null && prev.threadId === threadId
                ? prev.version + (bumpVersion ? 1 : 0)
                : 0,
          }));
        },
        (cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)),
      );
    },
    [rpc, threadId],
  );

  useEffect(() => {
    setLoaded(null);
    load(false);
  }, [load]);

  // Another window (or tab) saved this thread's notes: adopt its text, but
  // only while the user isn't typing here. An unfocused editor has already
  // flushed its pending save on blur, so remounting loses nothing.
  useRealtime(NOTES_CHANGED, (payload) => {
    if (!isNotesChanged(payload)) return;
    if (payload.threadId !== threadId || payload.origin === origin) return;
    const container = containerRef.current;
    if (container !== null && container.contains(document.activeElement)) return;
    load(true);
  });

  const onSave = useCallback(
    (body: string) => {
      rpc.call("notes_set", { threadId, body, origin }).then(
        () => setError(null),
        (cause: unknown) =>
          setError(
            `Not saved: ${cause instanceof Error ? cause.message : String(cause)}. It retries on your next edit.`,
          ),
      );
    },
    [rpc, threadId, origin],
  );

  const onOpenLink = useCallback((href: string) => {
    window.open(href, "_blank", "noopener,noreferrer");
  }, []);

  const editor = useMemo(() => {
    if (loaded === null || loaded.threadId !== threadId) return null;
    return (
      <MarkdownEditor
        key={`${loaded.threadId}:${loaded.version}`}
        ref={handleRef}
        noteId={loaded.threadId}
        initialBody={loaded.body}
        onSave={onSave}
        onOpenLink={onOpenLink}
        placeholder={PLACEHOLDER}
        className="size-full"
      />
    );
  }, [loaded, threadId, onSave, onOpenLink]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative flex shrink-0 items-center gap-1.5 border-b border-border py-1 pl-3 pr-1.5">
        <Icon name="Edit" className="size-3.5 text-muted-foreground" aria-hidden />
        <span className="flex-1 text-xs font-medium">Notes</span>
        <ShortcutsHelp />
      </div>
      {error !== null ? (
        <p role="alert" className="shrink-0 border-b border-border px-3 py-1.5 text-xs text-destructive">
          {error}
        </p>
      ) : null}
      <div ref={containerRef} className="min-h-0 flex-1 overflow-hidden">
        {editor ?? (
          <p className="p-3 text-xs text-muted-foreground">
            {error === null ? "Loading…" : null}
          </p>
        )}
      </div>
    </div>
  );
}

export default definePluginApp((app) => {
  app.slots.experimental_tab({
    context: { kind: "thread" },
    availability: "fixed",
    id: "notes",
    title: "Notes",
    icon: "Edit",
    layout: "flush",
    component: NotesTab,
  });
});
