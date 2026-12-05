---
title: "CLIのインストール"
sidebar:
  order: 1
---

## Goからインストールする場合

Goを使ってMCL CLIをインストールする場合は、利用する環境に対応したGoを[公式サイト](https://go.dev/doc/install)からインストールしてください。

## CLIのインストール方法

Goを使う場合は、最新のCLIをインストールします。

```sh
go install github.com/manifest-configuration-language/mcl/cmd/mcl@latest
```

`go install`は実行ファイルをGoの`GOBIN`へ配置します。`GOBIN`を設定していない場合は`GOPATH/bin`が使われるため、そのディレクトリを`PATH`に追加してください。

miseを使う場合は、GitHub ReleaseからOSとアーキテクチャに合う安定版アーカイブをインストールできます。`latest`はprereleaseを除外します。

```sh
mise use -g github:manifest-configuration-language/mcl
```

インストール後にバージョンを表示して確認します。

```sh
mcl version
```

次は[最初のManifest](/getting-started/quickstart/)を作成します。
