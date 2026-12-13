---
title: "プロジェクト設定"
sidebar:
  order: 6
---

プロジェクトルートの`mcl.toml`で、プロジェクト全体に適用する入力を設定できます。設定内のパスはプロジェクトルートからの相対パスです。

## 1つのentryを複数の環境で使う

たとえば、`apps/worker/main.mcl`をeastとwestに適用するとします。適用先の違いを`variant`として宣言し、同じディレクトリの`app.json`に環境別の入力を置きます。

```toml project=mcl.toml
# mcl.toml
[project]
kind = "kubernetes"

[project.kubernetes_versions]
east = "v1.37.1"
west = "v1.36.4"

[[project.entries]]
glob = "apps/*/main.mcl"
inventory = "app.json"
variants_path = "clusters"
variant_parameter = "cluster"
namespace_path = "namespace"
```

```json project=apps/worker/app.json
{
  "namespace": "sample",
  "clusters": {
    "east": { "location": "Tokyo" },
    "west": { "location": "Osaka" }
  }
}
```

```mcl project=apps/worker/main.mcl
# apps/worker/main.mcl
param cluster: String
param location: String

emit resource "v1/ConfigMap":
  metadata:
    name: cluster
  data:
    location: location
```

`glob`はプロジェクトルート、`inventory`は各entryの親ディレクトリからの相対パスです。inventoryにはJSON・YAML・TOMLのオブジェクトを使えます。`clusters`のキーが`cluster`、値のMap内の各キーが追加のparameterになります。未宣言の入力や同じparameterの重複、空のglob、一致するentryとvariantの重複はエラーです。`namespace_path`はResourceの重複検査などに使う出力先であり、parameterや出力に自動追加されません。

```sh
mcl entries --all --format json
mcl update --all
mcl check --all
mcl render --all --variant west --output-dir ./out
```

この例の出力先は`out/west/apps/worker/main.yaml`です。詳しくは[CLIガイド](/reference/cli/#プロジェクト全体の操作)をご覧ください。

### 固定の適用先と所有者

1つの適用先に固定するentryは、inventoryの代わりに`variant`と`parameters`を指定します。`group`の既定値は定常管理用の`steady`です。初期構築後に別のentryへ引き継ぐ場合のみ、初期構築側を`bootstrap`に分けます。

```toml
[[project.entries]]
glob = "bootstrap/agent/main.mcl"
group = "bootstrap"
namespace = "sample"
variant = "west"
[project.entries.parameters]
cluster = "west"
```

`mcl check --all`は同じvariant・group内で、API group、Kind、実効namespace、名前からResourceの所有者を照合します。API versionの違いは別の所有者を許す理由になりません。アプリをまたぐ参照は最終的なManifestから検証し、別のentryのNodeを`ref`することはできません。

### 実行時に作られるResourceとRule

Operatorの生成するServiceなど、出力に含まれない参照先には正確な識別情報と理由を宣言します。ワイルドカードは使用できません。外部Resource宣言はManifestには出力されず、Serviceのポート番号など宣言していない情報の正しさを保証しません。

```toml
[[validation.external_resources]]
variant = "west"
api_version = "v1"
kind = "Service"
namespace = "sample"
name = "generated-metrics"
reason = "Created by the monitoring operator"

[[validation.rules]]
module = "policies/ownership.mcl"
rule = "ownership"
scope = "variant"
```

`rule`にはモジュールの`export rule`を指定します。`scope = "entry"`はentryごと、`"variant"`は同一variant・groupの出力をまとめて検査します。

## CRD Schema

同じvariantの別entryが出力するCRDのSchemaも利用できます。`mcl update --all`でSchemaの出典とdigestをlockに記録します。CLIやPluginから個別のアプリをレンダリングするときも、この情報を利用します。Chartから得られない外部のCRDだけを明示的に追加してください。

`[[crd_schemas]]`でCRD Schemaの取得元を宣言します。取得元にはHTTPS、Git、OCIを指定できます。

```toml
[[crd_schemas]]
source = "https://example.org/operator/crds.yaml"

[[crd_schemas]]
source = "git+https://github.com/example/operator.git"
revision = "0123456789abcdef0123456789abcdef01234567"
directory = "config/crd/bases"
files = ["operator.example.io_widgets.yaml"]

[[crd_schemas]]
source = "oci://ghcr.io/example/operator-chart"
version = "1.2.3"
```

HTTPSの取得元にはYAMLファイルを指定し、queryやfragmentは付けません。Gitの取得元には完全な小文字のcommit SHA-1とリポジトリ内のディレクトリが必要です。`files`を指定すると、Gitディレクトリから使うYAMLファイルを選択できます。OCIの取得元はバージョン付きHelm Chartを指定し、Chartの`crds/`にある静的なCRDファイルを読み込みます。OCIで`files`を指定した場合、パスは`crds/`からの相対パスです。Helm templateはSchema取得のためにレンダリングされません。

同じ取得元の設定は一度だけ読み込まれ、複数の`files`指定は統合されます。CRD以外のYAML文書は無視され、少なくとも1つの有効なCRDが必要です。同じgroup、version、kindに対する競合Schemaや、重複したファイル選択はエラーになります。

設定後に`mcl update`を実行すると、取得した内容またはアーカイブのdigestを`mcl.lock`に記録し、コンテンツをcacheに保存します。通常の評価はlock済みのcacheを使うためネットワーク接続を必要としません。既存のlockに記録された依存を取得してcacheを補う場合は、`mcl fetch --locked main.mcl`を使います。このコマンドはlockを変更せず、digestを検証します。

取得したCRD SchemaはKubernetes検証ライブラリでコンパイルされ、出力するCustom Resource、構造化List制約、CEL ruleの検証に使われます。

## Kubernetes Schemaのバージョン

MCLにはKubernetes OpenAPI Schemaの`v1.36.4`と`v1.37.1`が含まれます。既定では`v1.37.1`を使います。対象クラスタに合わせるには、`render`、`check`、`explain`、`diff`、`update`、`fetch`に`--kubernetes-version`を指定します。

```sh
mcl render main.mcl --kubernetes-version v1.36.4
```

未対応のバージョンを指定するとエラーになります。別のバージョンへ自動的に切り替わることはありません。

外部データの取得とモジュールの使い方は[依存ファイルガイド](/guide/dependencies/)を参照してください。
