---
title: "関数とListの合成"
sidebar:
  order: 5
---

関数の引数、型付き設定、Listの展開を使って、複数のResourceを再利用可能な単位に分けて組み立てます。

## 関数の引数

必須引数は宣言順に、デフォルト値のある引数は名前を付けて渡します。

```mcl verify snapshot=guide-function-default expect=0.name=api,0.image=example/api:1
fn container(name: String, image: String, args: List<String> = []) -> Map<String, Any>:
  name: name
  image: image
  args: args

let api = container("api", "example/api:1")
emit api
```

デフォルト値付きの`args`を指定するなら、`container("api", "example/api:1", args = arguments)`と書きます。必須の引数に名前を付けたり、`args`を位置で渡したりすることはできません。引数の重複、未知の引数、必須引数の省略はエラーになります。デフォルト値は引数を省略した場合に使われ、先に宣言した引数を参照できます。

## 型付き設定

大きな設定は型付きレコードに分け、関数へ渡せます。Mapのフィールドには`:`を、名前付き引数には`=`を使います。

```mcl verify snapshot=guide-function-service expect=0.metadata.name=api,0.spec.ports.0.port=8080
type ServiceConfig =
  name: String
  namespace: String
  port: Int

fn service(config: ServiceConfig) -> Map<String, Any>:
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

List内の`- ...items`は、`items`の要素を順番どおりに展開します。展開元にはListを指定します。

```mcl verify snapshot=guide-list-spread expect=0=0,1=1,2=2,3=3
let first =
  - 1
  - 2
let combined =
  - 0
  - ...first
  - ...[]
  - 3
emit each combined
```

展開は1段だけです。たとえばListを要素とする2件のListの展開はList要素を2つ追加し、内側のListまでは展開しません。`for`式の本体がListを返す場合も、結果はListのListです。グループ化したResourceをまとめるときは、必要なListを展開してから`emit each`へ渡します。

```mcl verify snapshot=guide-list-names expect=0.metadata.name=api,1.metadata.name=worker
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

Kubernetes用の出力にListそのものを`emit`することはできません。各要素を別の文書として出力するには`emit each`を使います。Listを残す場合はMapのフィールドに入れます。

## Kubernetes Resourceの合成

`with:`はKubernetes Resourceに対してもMapを再帰合成し、Listは丸ごと置き換えます。既存のsidecarを保ちながら名前でコンテナを更新するには、`std:manifest`をimportして`manifest.merge`を明示的に使います。Schemaが定めたmap Listはキーで照合し、set Listは重複しない要素を追加し、atomic Listは全体を置き換えます。

`deployment`には既存のDeploymentを指定します。[Podで2種類の合成を比較する例](/reference/expressions/)はそのまま実行できます。

```mcl fragment
import "std:manifest" as manifest

let patch =
  spec:
    template:
      spec:
        containers:
          - name: "api"
            image: "example/api:v2"
let updated = manifest.merge(deployment, patch)
```

Schemaでgranularと指定されたMapは省略したフィールドを維持し、atomic Mapは全体を置き換えます。`replace(value)`を置けるのは`with:`の既存フィールドの位置だけです。どちらの合成もローカルで行い、Kubernetes API ServerへのApplyやフィールド所有権の管理は行いません。

より広い合成例は[チュートリアル](/tutorial/composition-and-types/)を、関数構文は[関数リファレンス](/reference/functions/)を参照してください。
