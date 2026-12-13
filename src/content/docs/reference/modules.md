---
title: "モジュール"
sidebar:
  order: 2
---

## モジュール

相対パスのMCLファイルを`import`で読み込み、`export let`、`export type`、`export rule`で公開された定義を別モジュールから参照できます。インポートしたモジュール内の`emit`と`validate`はエラーになります。同じ出力に複数のファイルを参加させるには`include`を使います。エントリーファイルから親ディレクトリを上へ探索し、最も近い`mcl.toml`があるディレクトリをプロジェクトルートにします。`mcl.toml`がない場合は、エントリーファイルのディレクトリをルートとして扱います。import先はプロジェクトルート内に限定し、シンボリックリンクを通じたルート外への参照も拒否します。`mcl.lock`と`.mcl/cache/`もプロジェクトルートに置きます。

```mcl verify snapshot=reference-modules-1 fixture=modules-container expect=0.name=api
import "./components/container.mcl" as defaults

let container = defaults.container with:
  name: "api"

emit container
```

```mcl fragment
# components/container.mcl
let privateValue = "internal"

export let container =
  securityContext:
    allowPrivilegeEscalation: false
```

モジュール内で`export`を付けない定義は非公開です。標準ライブラリは`import "std:list" as lists`のように明示的に読み込み、`lists.map`のように別名で参照します。`len`、`clone`と、構文の`ref`、`schema`、`replace`にはimportは不要です。

MCLモジュール以外のファイルは`import text`で`String`として読み込めます。ファイル内容はUTF-8として検証し、末尾改行を含む内容をそのまま保持します。1ファイルあたり16 MiB、プロジェクト内のテキストimport全体で64 MiBまでです。text importもMCL importと同じ相対パス、プロジェクトルート制約、シンボリックリンク制約に従い、依存ファイルとして追跡されます。

```mcl fragment
import text "./_configs/values.yaml" as values

let configMap =
  apiVersion: "v1"
  kind: "ConfigMap"
  data:
    "values.yaml": values

emit configMap
```

`export type`で公開された型は、import aliasを使って型注釈に指定できます。exportされた構造型が非公開の型エイリアスを参照する場合も、定義元の型環境で検証します。

```mcl verify snapshot=reference-modules-2 fixture=module-type-annotation expect=0.name=api,0.image=example.test/api:v1
import "./types.mcl" as types

let container: types.Container =
  name: "api"
  image: "example.test/api:v1"
emit container
```

## 同じBundleに出力するinclude

`worker.mcl`の`emit`を、呼び出し元の`include`の位置で実行します。ファイルをまたいでも`ref`は同じBundle内の最終的なNodeを参照します。

```mcl fragment
# worker.mcl
param namespace: String

export let config = resource "v1/ConfigMap":
  metadata:
    name: "worker"
    namespace: namespace
  data:
    mode: "active"

emit config
```

```mcl verify snapshot=include-worker fixture=include-worker expect=0.kind=ConfigMap,0.metadata.namespace=sample,1.kind=Service,1.metadata.name=worker,1.spec.ports.0.port=8080,1.spec.ports.1.port=9090
include "./worker.mcl" as worker with:
  namespace: "sample"

let service = resource "v1/Service":
  metadata:
    name: ref(worker.config).metadata.name
    namespace: ref(worker.config).metadata.namespace
  spec:
    ports:
      - name: "http"
        port: 80
        protocol: "TCP"
      - name: "metrics"
        port: 9090
        protocol: "TCP"

let revised = service with:
  spec:
    ports:
      update item where item.name == "http":
        port: 8080

emit revised
```

子は親の変数を暗黙に参照しません。`with:`で子の`param`に値を渡し、`as`で指定した名前から子の`export`だけを参照します。引数が不要なら`with:`、公開値を参照しないなら`as`を省略できます。例えば`include "./labels.mcl"`だけでも子の出力は追加されます。

パスにはプロジェクト内の文字列リテラルを指定します。入れ子は可能ですが、循環や、別の相対パスで同じファイルを繰り返し読み込むことはできません。複数インスタンスを作る場合は関数を使います。
