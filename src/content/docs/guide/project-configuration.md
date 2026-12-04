---
title: "プロジェクト設定"
sidebar:
  order: 6
---

プロジェクトルートの`mcl.toml`で、プロジェクト全体に適用する入力を設定できます。設定内のパスはプロジェクトルートからの相対パスです。

## CRD Schema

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
