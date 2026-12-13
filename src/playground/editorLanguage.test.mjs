import assert from "node:assert/strict";
import test from "node:test";
import { EditorState } from "@codemirror/state";
import { parser } from "@manifest-configuration-language/language";
import { starterCompletions } from "./editorLanguage.ts";

test("new syntax snippets insert valid MCL, including nested indentation and tab stops", () => {
  const snippets = new Map(
    starterCompletions((key) => key).map(({ trigger, completion }) => [trigger, completion]),
  );
  for (const [trigger, prefix] of [
    ["node", "emit "],
    ["resource", "emit "],
    ["include", ""],
    ["update", 'let items =\n  - name: "api"\nlet changed = items with:\n  '],
  ]) {
    const editor = {
      state: EditorState.create({ doc: prefix + trigger }),
      dispatch(transaction) {
        this.state = transaction.state;
      },
    };
    const completion = snippets.get(trigger);
    completion.apply(editor, completion, prefix.length, editor.state.doc.length);
    const source = editor.state.doc.toString() + "\n";
    assert.doesNotMatch(source, /\$(?:\d|\{)/);
    parser.parse(source).iterate({
      enter(node) {
        assert.ok(!node.type.isError, "invalid " + trigger + " snippet: " + source);
      },
    });
  }
});
