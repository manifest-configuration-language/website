---
title: "エディターとデプロイ"
---

MCL CLI、VS Code拡張、Argo CD Pluginを組み合わせて、ローカル開発からManifest生成まで利用できます。

## VS Code

[Visual Studio Marketplace から MCL をインストール](https://marketplace.visualstudio.com/items?itemName=walnuts1018.mcl-vscode)すると、`.mcl` ファイルで構文の色分けとスニペットを使えます。Marketplace を利用しない場合は、[拡張のリリース](https://github.com/manifest-configuration-language/vscode/releases/latest)から拡張子が `.vsix` のファイルをダウンロードし、VS Code の拡張機能ビューで **… → Install from VSIX...** を選びます。

### 診断・補完・整形を使う

[CLI をインストール](/getting-started/installation/)し、VS Code を起動する環境で `mcl version` を実行できることを確認します。`.mcl` ファイルを開くと、拡張が既定で `mcl lsp` を起動します。定義への移動と名前の変更も利用できます。

`resource`、`include`、`update`のスニペットを使うには、拡張とCLIを合わせて更新してください。宣言したentryではinventoryのvariantに沿って診断されます。`include`のパスから別ファイルの定義に移動できます。[Playgroundの例](/playground/?example=projects%2Finclude-and-patch)でもこの3つの構文を試せます。

CLI が見つからない場合は、設定で `@ext:walnuts1018.mcl-vscode` を検索し、`mcl.server.path` に実行ファイルの絶対パスを指定します。Windows では `mcl.exe` を指定します。起動引数を変更する場合だけ `mcl.server.args` を設定します。既定値は `["lsp"]` です。どちらの設定を変更してもサーバーは自動で再起動します。

- フォルダーが1つなら、`./bin/mcl` などの相対パスはそのフォルダーが基準です。`${workspaceFolder}/bin/mcl` も使えます。
- フォルダーがない場合と複数ある場合は、相対パスの基準が拡張ホストの作業ディレクトリになり、`${workspaceFolder}` は使えません。絶対パスか PATH 上の実行ファイル名を指定してください。複数のフォルダーも1つのサーバーが処理します。

### ログを確認する

コマンドパレットの **MCL: Show Language Server Output** で起動ログを確認できます。サーバーを手動で再起動するには **MCL: Restart Language Server** を実行します。

通信を調べる場合は、出力パネルで **MCL Language Server** チャンネルのログレベルを **Trace** に変更してください。`mcl.trace.server` は有効・無効ではなくログの詳細度を指定します。`messages`（既定）は通信の概要、`verbose` は文書本文を含み得る通信内容まで記録します。共有する前に内容を確認してください。

調査後はログレベルを元の **Info** などに戻すと、通信の記録が止まります。ログレベルと詳細度の変更にサーバーの再起動は不要です。

## Argo CD

[MCL Argo CD Plugin](https://github.com/manifest-configuration-language/argocd-plugin)はArgo CD Config Management Plugin SidecarとしてMCLプロジェクトを評価し、LifecycleイベントをArgo CD HookやSync Waveへ変換します。Applicationのソースディレクトリに`main.mcl`を置き、`plugin: {}`で自動検出できます。

Pluginの導入にはArgo CD v3.6.1が必要です。運用手順は[インストール](/integrations/argocd/installation/)、[設定](/integrations/argocd/configuration/)、[Lifecycle](/integrations/argocd/lifecycle/)、[OpenTelemetry](/integrations/argocd/observability/)、[セキュリティ](/integrations/argocd/security/)、[トラブルシューティング](/integrations/argocd/troubleshooting/)、[MCL SDKとLockの互換性](/integrations/argocd/mcl-versions/)を参照してください。

Argo CD PluginはManifestを生成するもので、Kubernetes APIへ直接適用しません。Sync、Diff、Health、Pruneなどの動作はArgo CDが管理します。

## Renovate

[共有プリセット](/integrations/renovate/)を使うと、アプリ側で依存の正規表現を保守せずに、Chart・コンテナイメージ・直接参照するCRDなどの更新を検出できます。
