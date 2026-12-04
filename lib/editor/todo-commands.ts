/**
 * Keyboard commands for todo lists (GFM task list items):
 *
 * - `toggleTodoList` (Mod-Shift-l, as in Apple Notes) turns the lines in the
 *   selection into todos, or back into plain text when they all are todos
 *   already. A bullet or numbered item keeps its marker and gains `[ ] `.
 * - `toggleTodoDone` (Mod-Enter) ticks or unticks the todos in the
 *   selection. On lines without a todo it does nothing and returns false, so
 *   the key falls through to the default keymap.
 *
 * The line math is plain string functions so it stays unit-testable.
 */
import type { ChangeSpec, StateCommand } from "@codemirror/state";
import { findTaskBoxInLine } from "./tasks";

/** A todo's prefix after the indentation: list marker, space(s), checkbox, space. */
const TODO_PREFIX_RE = /^([ \t]*)((?:[-*+]|\d{1,9}[.)])[ \t]+\[[ xX]\](?:[ \t]+|$))/;
/** A bullet or numbered list marker with its trailing whitespace. */
const LIST_MARKER_RE = /^([ \t]*)((?:[-*+]|\d{1,9}[.)])[ \t]+)/;
const INDENT_RE = /^[ \t]*/;

/** An edit relative to the start of the line. */
export interface LineEdit {
  from: number;
  to: number;
  insert: string;
}

export function isTodoLine(text: string): boolean {
  return TODO_PREFIX_RE.test(text);
}

/** The edit that makes `text` a todo (assumes it isn't one). */
export function addTodoEdit(text: string): LineEdit {
  const list = LIST_MARKER_RE.exec(text);
  if (list) {
    const at = list[1].length + list[2].length;
    return { from: at, to: at, insert: "[ ] " };
  }
  const at = INDENT_RE.exec(text)?.[0].length ?? 0;
  return { from: at, to: at, insert: "- [ ] " };
}

/** The edit that turns a todo back into plain text, keeping its indentation. */
export function removeTodoEdit(text: string): LineEdit | null {
  const match = TODO_PREFIX_RE.exec(text);
  if (!match) return null;
  const from = match[1].length;
  return { from, to: from + match[2].length, insert: "" };
}

/** Line numbers covered by the selection, without duplicates, in order. */
function selectedLines(state: Parameters<StateCommand>[0]["state"]): number[] {
  const seen = new Set<number>();
  for (const range of state.selection.ranges) {
    const first = state.doc.lineAt(range.from).number;
    let last = state.doc.lineAt(range.to).number;
    // A selection ending at column 0 doesn't include that line.
    if (last > first && state.doc.line(last).from === range.to) last -= 1;
    for (let n = first; n <= last; n++) seen.add(n);
  }
  return [...seen].sort((a, b) => a - b);
}

export const toggleTodoList: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly) return false;
  let lines = selectedLines(state).map((n) => state.doc.line(n));
  // Across several lines, leave blank ones alone.
  if (lines.length > 1) lines = lines.filter((line) => line.text.trim() !== "");
  if (lines.length === 0) return false;

  const allTodos = lines.every((line) => isTodoLine(line.text));
  const specs: ChangeSpec[] = [];
  for (const line of lines) {
    const edit = allTodos
      ? removeTodoEdit(line.text)
      : isTodoLine(line.text)
        ? null
        : addTodoEdit(line.text);
    if (edit) specs.push({ from: line.from + edit.from, to: line.from + edit.to, insert: edit.insert });
  }
  if (specs.length === 0) return false;

  const changes = state.changes(specs);
  // assoc 1: a caret sitting where "- [ ] " goes ends up after it.
  dispatch(
    state.update({
      changes,
      selection: state.selection.map(changes, 1),
      scrollIntoView: true,
      userEvent: "input",
    }),
  );
  return true;
};

export const toggleTodoDone: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly) return false;
  const specs: ChangeSpec[] = [];
  for (const n of selectedLines(state)) {
    const line = state.doc.line(n);
    const column = findTaskBoxInLine(line.text);
    if (column === null) continue;
    const at = line.from + column;
    specs.push({ from: at, to: at + 1, insert: line.text.charAt(column) === " " ? "x" : " " });
  }
  if (specs.length === 0) return false;
  dispatch(state.update({ changes: specs, userEvent: "input" }));
  return true;
};
