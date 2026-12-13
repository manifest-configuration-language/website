---
title: "依存ファイル"
sidebar:
  order: 4
---

MCLプロジェクト内で共有する定義は、相対パスのモジュールに分けて`import`します。公開する定義には`export`を付けます。

```mcl verify snapshot=guide-dependencies-1 fixture=modules-container expect=0.name=api
import "./components/container.mcl" as defaults

let container = defaults.container with:
  name: "api"

emit container
```

ConfigMapの値やテンプレートなど、複数行のテキストは`import text`でStringとして読み込めます。テキストファイルは通常のMCL importと同じプロジェクトルート内に置きます。

```mcl fragment
import text "./_configs/settings.yaml" as settings

let configMap =
  apiVersion: "v1"
  kind: "ConfigMap"
  metadata:
    name: "settings"
  data:
    "settings.yaml": settings

emit configMap
```

モジュール内に`emit`や`validate`は置かず、出力と検証はエントリーファイルに記述します。import先はプロジェクトルート内に限定されます。最寄りの`mcl.toml`がルートを決め、設定ファイルがない場合はエントリーファイルのディレクトリがルートになります。

Manifest、JSON Schema、Helm Chart、固定commitのGit sourceなど外部データを参照するときは、`mcl update`で取得し、生成された`mcl.lock`の差分を確認します。HTTPS依存の取得では、最大10回のHTTPS redirectを追従し、HTTPへ降格するredirectは拒否します。通常の評価はlockとコンテンツキャッシュを照合するため、外部ネットワークへ接続しません。依存を追加または更新するときは、lockに記録されたdigestと取得元をレビューしてください。

[プロジェクトのentry](/guide/project-configuration/)を宣言した場合は、`mcl update --all`で全variantの依存を1つの`mcl.lock`にまとめます。ロックをコミットし、別の環境では`mcl fetch --all --locked`でロックを変更せずにキャッシュを用意します。[複数のエントリーファイルを指定する方法](/reference/cli/#update)も参照してください。

## ネットワーク制限

依存取得時、MCLはDNSを解決し、プライベート、Loopback、Link-Local、Multicastなどの制限対象IPへの接続を拒否します。この制限は依存URLを使ったServer-Side Request Forgeryから実行環境を保護します。Proxy環境変数は依存取得に使いません。

信頼できるプライベートGit ServerやSchema Serverへ接続する場合は、運用者が`MCL_DANGEROUS_ALLOWED_PRIVATE_DESTINATIONS`に許可するRFC 1918 CIDRとPortを`CIDR:port`形式でカンマ区切りに指定します。例えば`10.96.0.123/32:8443`は、そのIPv4アドレスの8443番Portだけを許可します。Loopbackを許可する場合も`127.0.0.1/32:8443`のように単一アドレスとPortを指定できます。Link-Localは許可できず、未設定時はLoopbackを含む制限対象アドレスへの接続を拒否します。

プライベート依存先が社内CAで署名されている場合は、運用者が`MCL_EXTERNAL_CA_FILE`にPEM形式のCA証明書ファイルを指定できます。MCLはシステムCAを維持したまま指定CAを追加します。許可CIDR、Port、CAファイルは信頼された実行環境の設定として管理してください。許可範囲を広げると、Repository内の依存設定が接続できる宛先も増えるため、必要な宛先だけを指定し、信頼できないRepositoryを評価する環境では許可設定を使わないでください。

詳しくは[モジュール](/reference/modules/)、[Adapter関数](/reference/functions/)、[CLIの依存更新](/reference/cli/#update)を参照してください。
