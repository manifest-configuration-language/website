---
title: "言語仕様"
sidebar:
  order: 8
---

# 言語仕様

このページはMCLの処理モデルを概説します。詳細は[構文と値](/reference/syntax/)、[型](/reference/types/)、[検証](/reference/validation/)を参照してください。MCLはYAMLそのものではなく、Manifestなどの構造化データを生成するインデント形式の言語です。

## ソースファイル

ソースファイルには、先頭の`import`、値・関数・型・Ruleの定義、`emit`文、明示的な検証を記述します。モジュールは相対パスで読み込み、別モジュールから利用する定義には`export`を付けます。`import`は定義だけを参照します。別ファイルの出力も同じBundleに含めるときは[`include`](/reference/modules/)を使います。

```mcl verify snapshot=reference-spec-1 fixture=spec-defaults expect=0.metadata.name=catalog
import "./defaults.mcl" as defaults

let service = defaults.service with:
  metadata:
    name: "catalog"

emit service
```

## 値と式

値はString、整数、Decimal、Bool、`null`、Map、Listです。MapとListはインデントで記述します。空のMapとListには`{}`と`[]`を使います。Mapキーは識別子または二重引用符で囲んだStringです。コメントは`#`から行末までです。

式には名前とフィールドの参照、List添字、関数呼び出し、ラムダ、条件式、`if`式、List内包表記、演算子、`with:`による合成、`without:`によるフィールド削除があります。Stringは二重引用符または三重二重引用符で囲みます。

MCLにはYAMLの暗黙型変換、シングルクォート、YAMLのanchor・alias・tag構文はありません。YAML入力を取り込む場合は`std:manifest` Adapterを使います。

## 宣言と評価

`let`定義は不変で、定義後の名前を参照できます。循環する値定義は評価前にエラーになります。関数は`fn`またはラムダで定義します。`type`は型名、`rule`は検証条件を定義します。`emit`で出力する値を指定し、複数の値は宣言順のYAML文書になります。Listを`emit`するとList全体が単一のYAML Sequence文書になります。`emit each`はListの要素を個別の出力として扱います。Kubernetes向けの`mcl check`と`mcl render`は通常のList Artifactを拒否し、各Resourceを`emit each`で出力するよう要求します。

`with:`はMapを再帰合成し、右側を優先します。Listを指定すれば全体を置き換えます。特定の1要素だけを合成するには[`update item where 条件:`](/reference/expressions/)を使います。Kubernetes Schemaによる合成は`std:manifest`から`manifest.merge(base, patch)`を明示的に呼び出します。`without:`は指定したMapフィールドを削除します。いずれも元の値を変更しません。

## 型検査と検証

型注釈には基本型、構造型、List・Map・Function・Node型、Union、文字列リテラル型、ジェネリック型を使えます。構造型は閉じた型で、必須フィールドの欠落と未宣言フィールドをエラーにします。Union型の条件付き絞り込みや式の型推論は実装範囲内で行いますが、すべての式の組み合わせを静的に推論するわけではありません。

`validate`でRuleを実行します。Ruleは`require`式で条件を宣言し、すべての条件が`true`の場合に成功します。検証は値を書き換えません。JSON Schema、Kubernetes Resource Schema、CRD Schemaを使う検証はAdapterまたはSchema型を通じて行います。

## 出力と外部入力

CLIの`check`はソースを解析・評価し、出力可能性とResource識別情報を検証します。`render`はBundleをYAMLまたはJSONへ出力します。Adapterで参照する外部データは`mcl update`でロックし、通常の評価ではロック済みキャッシュを使います。

Parser、AST、Formatterを含む実装構造は[内部仕様](/internals/)で説明します。実際の文法、数値やファイルの上限、エラー条件は[構文と値](/reference/syntax/)を正とします。このページは独立したEBNFではなく、現在の実装に沿った概要です。
