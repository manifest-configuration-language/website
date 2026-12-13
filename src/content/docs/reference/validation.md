---
title: "検証"
sidebar:
  order: 7
---

## Ruleによる検証

Ruleは型付きの1つの引数を受け取り、`require`式がすべて`true`の場合に成功します。引数型と、型推論できる`require`式はRuleの定義時に検査します。`export rule`で別モジュールに公開できます。Ruleを定義しただけでは実行されません。`emit`の後の`validate`で明示的に検査するか、[型エイリアスの制約](/reference/types/#rule付きの型エイリアス)として宣言します。検証はNode参照の解決後に行い、値を変更しません。

`require`から別のRuleを呼び出すと、子Ruleの違反も親Ruleの検証結果に含まれます。

`require`の末尾に`message "..."`を指定すると、その条件に固有の診断文を設定できます。メッセージは文字列リテラルに限定し、機密情報の保護対象ではActualと対象リソース識別子を伏せます。省略した場合は従来どおり式とActualから診断文を生成します。

検査の対象を次のいずれかで指定します。

- `validate value x using check` は指定した値だけを検証します。
- `validate output using check` は、すべてのArtifactを出力順に並べた`List<Any>`を1回渡します。Node参照は解決済みで、Lifecycle metadataは含みません。空のBundleでは空Listを渡します。
- `validate descendants by type T using check` は、出力内の`T`に適合する値を検査します。互換な型注釈があれば、合成後に型が崩れても候補に残し、Ruleの引数型との不一致を報告します。互換な注釈がなければ、Kubernetes Schemaの有無にかかわらず現在値で判断します。
- `validate descendants by schema T using check` は、Schema上の型が`T`と互換または静的に不明な箇所を選び、現在値をRuleの引数型で検査します。組み込みのOpenAPI Schemaと同一Bundle内のCRD Schemaが対象です。文字列の`apiVersion`と`kind`を持つResourceに対応するSchemaが見つからなければ、診断を返します。
- `validate descendants where predicates.isService using check` は、述語が真になる箇所を選びます。

`descendants`は出力位置ごとに一致を数え、同じ位置のNodeと中身を二重に数えません。既定では1件以上の一致が必要です。0件でもよい場合は`validate descendants by type T minMatches 0 using check`と書きます。`minMatches`は0から100,000までの整数リテラルです。

```mcl verify snapshot=reference-validation-1 expect=0.securityContext.allowPrivilegeEscalation=false
type Container =
  securityContext:
    allowPrivilegeEscalation: Bool
let container: Container =
  securityContext:
    allowPrivilegeEscalation: false
rule hardened(container: Container):
  require container.securityContext.allowPrivilegeEscalation == false message "allowPrivilegeEscalation must be false"
emit container
validate value container using hardened
```

`require`式は型付き評価器で評価されるため、`Any`型やOptional参照（`?.`）を直接含む条件式は現在サポートされていません。Ruleの引数型には構造型で具体的なフィールド型を宣言してください。

## Rule制約の表現

複数Artifactを横断する制約には`validate output using ruleName`を使います。条件付き制約は`require`内の条件式、論理演算子、`if`式で記述できます。条件専用のRule宣言構文は設けません。

Parser、Formatter、型付きIRなど内部設計の方針は[ParserとASTの再設計](/internals/parser-ast/)を参照してください。
