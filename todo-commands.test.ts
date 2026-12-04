import { strict as assert } from "node:assert";
import { test } from "node:test";
import { EditorSelection, EditorState, type StateCommand } from "@codemirror/state";
import { toggleTodoDone, toggleTodoList } from "./lib/editor/todo-commands";

/** Runs `cmd` on `doc` with the selection anchor..head; returns the result. */
function run(cmd: StateCommand, doc: string, anchor: number, head = anchor) {
  let state = EditorState.create({ doc, selection: EditorSelection.single(anchor, head) });
  const ok = cmd({ state, dispatch: (tr) => { state = tr.state; } });
  return { ok, doc: state.doc.toString(), head: state.selection.main.head };
}

test("plain -> todo, caret after prefix", () => { const r = run(toggleTodoList, "", 0); assert.equal(r.doc, "- [ ] "); assert.equal(r.head, 6); });
test("text -> todo keeps indent", () => assert.equal(run(toggleTodoList, "  buy milk", 4).doc, "  - [ ] buy milk"));
test("bullet -> todo", () => assert.equal(run(toggleTodoList, "- buy", 3).doc, "- [ ] buy"));
test("numbered -> todo", () => assert.equal(run(toggleTodoList, "1. buy", 3).doc, "1. [ ] buy"));
test("todo -> plain", () => assert.equal(run(toggleTodoList, "  - [x] buy", 9).doc, "  buy"));
test("mixed multi-line adds, skips blanks", () => assert.equal(run(toggleTodoList, "a\n\n- [ ] b\nc", 0, 12).doc, "- [ ] a\n\n- [ ] b\n- [ ] c"));
test("all todos multi-line removes", () => assert.equal(run(toggleTodoList, "- [ ] a\n- [x] b", 0, 13).doc, "a\nb"));
test("tick", () => assert.equal(run(toggleTodoDone, "- [ ] a", 7).doc, "- [x] a"));
test("untick", () => assert.equal(run(toggleTodoDone, "- [X] a", 7).doc, "- [ ] a"));
test("non-todo falls through", () => assert.equal(run(toggleTodoDone, "plain", 2).ok, false));
