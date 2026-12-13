---
title: "ブラウザーとエディターへの組み込み"
sidebar:
  order: 2
---

Web アプリで MCL を実行するには `@manifest-configuration-language/browser`、入力を色分けするには `@manifest-configuration-language/language` を使います。Playground と同じ結果を得るには、[website が使う2パッケージ](https://github.com/manifest-configuration-language/website/blob/main/package.json)のバージョンをそろえて固定してください。

## ブラウザーで YAML を生成する

```js
import { createMclRuntime } from "@manifest-configuration-language/browser";

const runtime = createMclRuntime();
try {
  await runtime.warmUp();
  const project = runtime.openProject({
    "main.mcl": 'import text "./name.txt" as name\nlet item =\n  name: name\nemit item\n',
    "name.txt": "catalog",
  });
  const { yaml } = await project.run("render", { entrypoint: "main.mcl" });
  console.log(yaml);

  const updated = project.patch({ set: { "name.txt": "worker" } });
  console.log((await updated.run("render")).yaml);
} finally {
  runtime.dispose();
}
```

`warmUp()` は専用 Worker と WebAssembly の準備を先に始めます。ビルド後も SDK が参照する Worker、`mcl.wasm`、同じ配布物の `wasm_exec.js` を取得できるようにします。WASM は `application/wasm` で配信してください。ソースと依存ファイルはプロジェクト相対パスで渡し、バイナリには `Uint8Array` を使います。Worker は評価中に外部から依存ファイルを取得しません。

エディターでは入力のたびに起動し直さず、同じランタイムを使います。`patch` は新しいプロジェクトを返すため、以降の操作では戻り値を使ってください。削除は `project.patch({ delete: ["old.txt"] })` です。画面を閉じるときは `dispose()` を呼びます。

## 操作の中断と再実行

`project.run("lint", { signal: controller.signal, timeoutMs: 10000 })` で AbortController のシグナルと、初期化後の操作時間の上限を指定できます。Worker 起動時間は別の `initializationTimeoutMs` で設定します。実行中の操作の中断やタイムアウトで Worker が終了すると、次回の操作時に新しい Worker へ内容が復元されます。連続編集では、以前の入力に対する結果を新しい入力に適用しないようリビジョンを照合してください。

## CodeMirror の構文支援

```js
import { EditorState } from "@codemirror/state";
import { mclLanguageSupport } from "@manifest-configuration-language/language";

const state = EditorState.create({
  doc: "emit 42\n",
  extensions: [mclLanguageSupport()],
});
console.log(state.doc.lines);
```

構文ハイライトと括弧の補完だけでは、型検査や評価は行われません。診断や出力が必要な場合は Browser SDK を併用します。TextMate 文法だけを使う場合は `@manifest-configuration-language/language/textmate` から JSON を読み込みます。

`render` の `sourceMap` は、生成した YAML のキーや値を MCL ファイルに対応付けます。`range` の行と文字は 0 始まり、文字位置は UTF-16 コード単位、終了位置は範囲外です。CodeMirror の `doc.line()` は 1 始まりなので、`doc.line(start.line + 1).from + start.character` でオフセットに変換します。`sourceMap.complete` が false の場合、対応が見つからない箇所へのジャンプは無効にしてください。

[Playground で使える機能とサイト固有の制限](/playground/capabilities/)も参照してください。
