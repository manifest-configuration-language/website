---
title: "Kubernetes Manifest"
sidebar:
  order: 1
---

`resource`にAPIバージョンとKindを指定し、`emit`で出力します。複数Resourceを別々のYAML文書として出力するには`emit each`を使います。

```mcl verify snapshot=guide-kubernetes-1 expect=0.metadata.name=api
let appName = "api"

let deployment = resource "apps/v1/Deployment":
  metadata:
    name: appName
  spec:
    replicas: 2
    selector:
      matchLabels:
        app: appName
    template:
      metadata:
        labels:
          app: appName
      spec:
        containers:
          - name: appName
            image: "example.test/api:v1"

emit deployment
```

`"v1/Service"`はcore group、`"apps/v1/Deployment"`はapps groupです。最後の`/`で分けた`apiVersion`と`kind`が出力に加わります。本文での再宣言や`with:`による書き換えはできません。`resource`は`node`と同じく、合成後も`ref`から同じ対象を参照できます。`metadata.namespace`は自動では追加されません。

まず`mcl check main.mcl`で構文、評価結果、Resourceの識別情報を検証します。`mcl render main.mcl`は検証後のManifestをYAMLとして出力します。`check`はファイルを変更せず、Manifestも出力しません。

複数のResourceを生成する場合は、Listを作って`emit each resources`で出力します。通常の`emit resources`はList全体を一つのYAML Sequenceとして扱うため、Kubernetes向けの`check`と`render`では受け付けません。

MCLはKubernetes APIサーバーに接続せず、kubeconfigも読み込みません。組み込みKindとCRDのscopeを使ってResourceを検査します。アプリごとに定義を分ける場合は[プロジェクト設定](/guide/project-configuration/)で同じvariantのCRD Schemaを共有します。scopeが分かるNamespaced Resourceではnamespace省略を出力先のNamespaceとして扱います。出力先を指定しない`mcl`のCLIでは`default`です。Go SDKは`NewBundleOutputPlanForNamespace`で出力先を指定でき、Argo CDプラグインはApplicationのDestination Namespaceを使います。評価値にはNamespaceを追加しません。Cluster-scoped Resourceにnamespaceが指定されている場合はエラーにします。

詳しくは[組み込みScope情報](/reference/cli/#組み込みscope情報)、[構文と値](/reference/syntax/)、[検証](/reference/validation/)を参照してください。
