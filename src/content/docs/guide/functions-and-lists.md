---
title: "関数とListの合成"
sidebar:
  order: 5
---

関数の引数、型付き設定、Listの展開を使って、複数のResourceを再利用可能な単位に分けて組み立てます。

## 関数の引数

関数は`()`で呼び出します。複数の設定を受け取る関数では、名前付き引数を使うと値の意味が分かりやすくなります。

```mcl
fn container(name: String, image: String, args: List<String> = []) -> Map<String, Any> =
  name: name
  image: image
  args: args

let api = container(name = "api", image = "example/api:1")
```

名前付き引数は任意の順序で指定できます。位置引数を使う場合は、名前付き引数より前に置きます。引数の重複、未知の引数、必須引数の省略はエラーになります。デフォルト値は引数を省略した場合に使われ、先に宣言した引数を参照できます。

## 型付き設定

大きな設定は型付きレコードに分け、関数へ渡せます。Mapのフィールドには`:`を、名前付き引数には`=`を使います。

```mcl
type ServiceConfig =
  name: String
  namespace: String
  port: Int

fn service(config: ServiceConfig) -> Map<String, Any> = node:
  apiVersion: "v1"
  kind: "Service"
  metadata:
    name: config.name
    namespace: config.namespace
  spec:
    selector:
      app: config.name
    ports:
      - name: "http"
        port: config.port
        targetPort: config.port

let config: ServiceConfig =
  name: "api"
  namespace: "apps"
  port: 8080

emit service(config)
```

トップレベル関数は、ファイル内で後に宣言した関数も参照できます。通常の`let`定義は宣言順に評価されます。

## Listの展開

List内の`...items`は、`items`の要素を順番どおりに展開します。展開元にはListを指定します。

```mcl
let first = [1, 2]
let combined = [0, ...first, ...[], 3]
```

展開は1段だけです。たとえば`...[[1], [2]]`はList要素を2つ追加し、内側のListまでは展開しません。`for`式の本体がListを返す場合も、結果はListのListです。グループ化したResourceをまとめるときは、必要なListを展開してから`emit each`へ渡します。

```mcl
let names =
  - "api"
  - "worker"

let deployments =
  for name in names:
    apiVersion: "apps/v1"
    kind: "Deployment"
    metadata:
      name: name
    spec:
      replicas: 2
      selector:
        matchLabels:
          app: name
      template:
        metadata:
          labels:
            app: name
        spec:
          containers:
            - name: name
              image: "example.test/" + name + ":v1"

emit each deployments
```

通常のListを`emit`するとYAML Sequenceとして1つの文書になります。Listの各要素を別々のKubernetes Resourceとして出力するには`emit each`を使います。

## Kubernetes Resourceの合成

`with`はMapを再帰的にマージします。Kubernetes Resourceでは組み込みOpenAPI Schemaまたは登録済みCRD SchemaのList topologyに従い、map Listはキーで要素を照合し、set Listは重複しない要素を追加し、atomic ListはList全体を置き換えます。Schemaのない通常のMCL Listは置き換えます。

```mcl
let updated = deployment with:
  spec:
    template:
      spec:
        containers:
          - name: "api"
            image: "example/api:v2"
```

Schemaでgranularと指定されたMapは省略したフィールドを維持し、atomic Mapは全体を置き換えます。Schema topologyによらず値全体を置き換えるには`replace(value)`を使います。`with`はローカルの値を合成する機能で、Kubernetes API ServerへのApplyやフィールド所有権の管理は行いません。

より広い合成例は[チュートリアル](/tutorial/composition-and-types/)を、関数構文は[関数リファレンス](/reference/functions/)を参照してください。
