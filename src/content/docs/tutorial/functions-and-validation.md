---
title: "関数と検証"
sidebar:
  order: 2
---

# 関数と検証

名前付き関数とラムダを使って、値の変換や条件判定を再利用できます。次の例はListから本番用の値だけを選びます。

```mcl verify snapshot=tutorial-functions-and-validation-1 expect=0.spec.replicas=3,0.metadata.name=catalog
import "std:list" as lists

let environments =
  - name: "development"
    replicas: 1
  - name: "production"
    replicas: 3

let production = lists.exactlyOne(environments, fn(environment) => environment.name == "production")

let deployment =
  apiVersion: "apps/v1"
  kind: "Deployment"
  metadata:
    name: "catalog"
  spec:
    replicas: production.replicas
    selector:
      matchLabels:
        app: "catalog"
    template:
      metadata:
        labels:
          app: "catalog"
      spec:
        containers:
          - name: "catalog"
            image: "example.test.walnuts.dev/catalog:v1"

emit deployment
```

`exactlyOne`は述語に一致する要素がちょうど1つのとき、その要素を返します。一致する要素が0個または複数の場合はエラーです。

## Rule

`rule`は値の制約を定義し、`validate`で明示的に実行します。

```mcl verify snapshot=tutorial-functions-and-validation-2 expect=0.spec.replicas=2,0.metadata.name=catalog
type Metadata =
  name: String
type Container =
  name: String
  image: String
type Template =
  metadata:
    labels: Map<String, String>
  spec:
    containers: List<Container>
type Spec =
  replicas: Int
  selector:
    matchLabels: Map<String, String>
  template: Template
type Deployment =
  apiVersion: String
  kind: String
  metadata: Metadata
  spec: Spec

let deployment: Deployment =
  apiVersion: "apps/v1"
  kind: "Deployment"
  metadata:
    name: "catalog"
  spec:
    replicas: 2
    selector:
      matchLabels:
        app: "catalog"
    template:
      metadata:
        labels:
          app: "catalog"
      spec:
        containers:
          - name: "catalog"
            image: "example.test.walnuts.dev/catalog:v1"

rule scalable(resource: Deployment):
  require resource.spec.replicas >= 1 message "replicas must be at least 1"

emit deployment
validate value deployment using scalable
```

`require`の条件が`false`なら検証エラーになります。Ruleの検証は値を変更しません。Bundle全体や型に一致する子孫の検証など、検証対象の指定方法は[言語リファレンス](/reference/validation/)を参照してください。

## さらに学ぶ

- [標準ライブラリ](/reference/stdlib/)でList、Map、Adapterの関数を確認します。
- [言語仕様](/reference/spec/)で構文と評価の概要を確認します。
- [サンプル一覧](/examples/)からAdapterやSchemaを使う実例をPlaygroundで確認します。
