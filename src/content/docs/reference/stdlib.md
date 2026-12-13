---
title: "標準ライブラリ"
sidebar:
  order: 9
---

# 標準ライブラリ

標準ライブラリは`std:`モジュールを明示的にimportして、別名と関数名で使います。関数名・モジュール名・引数名の一覧は[生成された標準関数一覧](/reference/stdlib-functions/)、型検査と演算子・関数の詳細仕様は[標準関数](/reference/functions/)を参照してください。

```mcl verify snapshot=reference-stdlib-1 expect=0.distinctPorts.1=9090,0.key=mode
import "std:list" as lists
import "std:map" as maps

let ports =
  - 8080

let additionalPorts =
  - 8080
  - 9090

let distinctPorts = lists.union(ports, additionalPorts)
let settings =
  mode: "production"
let key = maps.keyOf(settings, "mode")

let output =
  distinctPorts: distinctPorts
  key: key

emit output
```

## importが不要な操作

`len`と`clone`は直接使えます。`ref`、`schema`、`replace`は言語構文です。`replace`は`with:`の既存フィールドを異なる型の値で置き換える場合にのみ使用でき、新しいフィールドには使えません。`clone`はNodeを含む値を複製し、新しいNode同一性を割り当てます。

## `std:list`

List操作用の`concat`、`union`、`flatten`、`replaceAt`、`mergeByKey`、`map`、`filter`、`exactlyOne`、`fold`を提供します。Listの要素やMapのキーの有無は`item in collection`で調べます。[mergeByKey](/reference/functions/)は指定キーが既存の項目と一致する場合にのみMapを再帰合成します。

```mcl verify snapshot=reference-stdlib-2 expect=0.total=17170,0.securePorts.1=9090
import "std:list" as lists

let ports =
  - 8080
  - 9090

let securePorts = lists.filter(ports, fn(port) => port > 8000)
let total = lists.fold(ports, 0, fn(sum, port) => sum + port)

let output =
  securePorts: securePorts
  total: total

emit output
```

## `std:string`

`import "std:string" as string`の後に`string.contains(text, part)`で部分文字列を検索できます。`string.split(text, separator)`は空でない区切り文字で分割します。連続する区切りの間や末尾の空文字列も保持します。

## `std:map`

`keyOf`はMapに指定したStringキーが存在することを確認してそのキー名を返します。`keys`はキーの文字列を辞書順で返します。

```mcl verify snapshot=stdlib-sorted-keys-split expect=0.keys.0=api,0.keys.1=worker,0.names.1="",0.names.2=worker
import "std:map" as maps
import "std:string" as strings

let replicas =
  worker: 1
  api: 3

let result =
  keys: maps.keys(replicas)
  names: strings.split("api,,worker", ",")

emit result
```

## `std:crypto` と `std:hash`

`std:crypto.sha256`は値を決定的なJSONバイト列へ変換して指定長の小文字16進SHA-256ダイジェストを返し、`std:hash.fnv1a64`は非暗号学的なFNV-1a 64-bitダイジェストを返します。

## Runtime parameters

Runtime parameterは標準関数ではなく、エントリーモジュールの`param name: Type [= default]`宣言で定義します。型、default、CLIからの指定方法は[CLIのRuntime parameters](/reference/cli/#runtime-parameters)を参照してください。

## `std:lifecycle`

`lifecycle.attach(resource, options)`は、必須の`lifecycle.AttachOptions`を使ってManifest MapにLifecycle metadata（`events`、`priority`、`wait`、`cleanup`）を付与します。`events`が受け付ける値は`bootstrap`、`before.create`、`after.create`、`before.update`、`after.update`、`before.delete`、`after.delete`、`before.rollback`、`after.rollback`、`verify`です。`cleanup`は`before-next-run`、`on-success`、`on-failure`を受け付けます。`mcl render`はHookを実行せず、`lifecycle.json`へ待機要件とcleanup設定を記録します。

## Adapter

`manifest.merge(base, patch)`はKubernetesのSchemaに従ってリソースを合成します。通常の`with:`とは[Listの扱い](/reference/expressions/)が異なります。

Adapter関数（`std:manifest.load`、`std:kustomize.build`、`std:helm.render`）は外部ファイルやChartを読み込み、Manifest Bundleを返します。パス制限、ロック、入力形式、オプションなどの詳細は[関数リファレンス](/reference/functions/)を参照してください。

例は[Manifest Adapter](/playground/?example=adapters%2Fmanifest)、[Kustomize Adapter](/playground/?example=adapters%2Fkustomize)、[Helm Adapter](/playground/?example=adapters%2Fhelm)をPlaygroundで確認できます。
