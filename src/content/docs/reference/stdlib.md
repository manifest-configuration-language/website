---
title: "標準ライブラリ"
sidebar:
  order: 9
---

# 標準ライブラリ

標準関数は名前を直接呼び出すか、`std:`モジュールをimportして使います。関数名・モジュール名・引数名の一覧は[生成された標準関数一覧](/reference/stdlib-functions/)、型検査と演算子・関数の詳細仕様は[標準関数](/reference/functions/)を参照してください。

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

## `std:core`

`len`、`replace`、`clone`を提供します。`replace`は`with:`の既存フィールドを異なる型の値で置き換える場合にのみ使用でき、新しいフィールドには使えません。`clone`はNodeを含む値を複製し、新しいNode同一性を割り当てます。

## `std:list`

List操作用の`contains`、`concat`、`union`、`flatten`、`replaceAt`、`mergeByKey`、`map`、`filter`、`exactlyOne`、`fold`を提供します。`contains`は第1引数がStringの場合は部分文字列検索になります。`mergeByKey`は指定キーでMapを再帰合成します。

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

## `std:map`

`keyOf`はMapに指定したStringキーが存在することを確認してそのキー名を返します。

## `std:crypto` と `std:hash`

`std:crypto.sha256`は値を決定的なJSONバイト列へ変換して指定長の小文字16進SHA-256ダイジェストを返し、`std:hash.fnv1a64`は非暗号学的なFNV-1a 64-bitダイジェストを返します。

## Runtime parameters

Runtime parameterは標準関数ではなく、エントリーモジュールの`param name: Type [= default]`宣言で定義します。型、default、CLIからの指定方法は[CLIのRuntime parameters](/reference/cli/#runtime-parameters)を参照してください。

## `std:lifecycle`

`attach`はManifest MapにLifecycle metadata（`events`、`priority`、`wait`、`cleanup`）を付与します。`events`が受け付ける値は`bootstrap`、`before.create`、`after.create`、`before.update`、`after.update`、`before.delete`、`after.delete`、`before.rollback`、`after.rollback`、`verify`です。`cleanup`は`before-next-run`、`on-success`、`on-failure`を受け付けます。`mcl render`はHookを実行せず、`lifecycle.json`へ待機要件とcleanup設定を記録します。

## Adapter

Adapter関数（`std:manifest.load`、`std:kustomize.build`、`std:helm.render`）は外部ファイルやChartを読み込み、Manifest Bundleを返します。パス制限、ロック、入力形式、オプションなどの詳細は[関数リファレンス](/reference/functions/)を参照してください。

例は[Manifest Adapter](/playground/?example=adapters%2Fmanifest)、[Kustomize Adapter](/playground/?example=adapters%2Fkustomize)、[Helm Adapter](/playground/?example=adapters%2Fhelm)をPlaygroundで確認できます。
