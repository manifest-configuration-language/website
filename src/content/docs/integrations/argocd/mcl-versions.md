---
title: "MCL SDKとLockの互換性"
---

# MCL SDKとLockの互換性

Pluginイメージは、ルートの`go.mod`で固定した単一のMCL SDKを組み込みます。旧SDK専用イメージやApplicationごとのSDK切替は提供しません。

`mcl.lock`の`version`はLockのファイル形式を識別します。Pluginが組み込むMCL SDKで読めるLock形式であれば、Lockに記録されたMCL、Go、Helm、Kustomizeのバージョンと実行中のツールチェーンが異なっても利用できます。これらの値は診断用の記録であり、同期を拒否する条件ではありません。依存するManifest、Chart、Gitソースなどは、Lockに固定されたDigestで引き続き検証されます。

このリリースで読み取る形式は**5だけ**です。異なる形式のLockを検出した場合は生成を中止します。古いLockをPluginで暗黙に移行することはできません。CLIを更新し、プロジェクトルートで`mcl update --all`を実行して変更をレビューしてください。

```sh
mcl version
docker run --rm --entrypoint /usr/local/bin/mcl-argocd "$IMAGE" version --json
```

`IMAGE`はデプロイするPluginイメージの参照です。`sdkVersion`とCLIのリリース、`lockFormat`と`mcl.lock`の`version`が一致することをCIで確認してください。Plugin自身のイメージタグはSDKのバージョンではありません。

MCLのソースコードはPluginに組み込んだSDKの言語仕様で評価します。より新しいCLIに導入された構文や関数を、古いSDKが解釈できる保証はありません。その場合はPluginのMCL SDK依存を更新してください。MCLを更新しただけで、すべてのManifestの出力内容が一致する保証もありません。

MCL SDKはGo Modulesの通常の依存更新としてRenovateで追跡します。新しい正式タグへの依存更新PRでPluginのUnit TestとArgo CD統合テストを検証し、Pluginイメージをリリースします。レンダリング中にMCL SDKをダウンロードしたり、Lockを書き換えたりすることはありません。
