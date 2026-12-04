---
title: "エディターとデプロイ"
---

MCL CLI、VS Code拡張、Argo CD Pluginを組み合わせて、ローカル開発からManifest生成まで利用できます。

## VS Code

[MCL for Visual Studio Code](https://github.com/manifest-configuration-language/vscode)は`.mcl`ファイルのSyntax HighlightingとLanguage Server機能を提供します。診断、補完、定義への移動、Rename、ドキュメント整形を利用するには、[MCL CLI](https://github.com/manifest-configuration-language/mcl/releases/latest)をインストールし、`mcl`コマンドをPATHから実行できるようにしてください。

Language Serverは既定で`mcl lsp`として起動します。設定を変更するには、VS CodeのSettingsで`MCL`を検索し、次の項目を指定してください。

- `mcl.server.path`はPATH上の実行ファイル名または絶対パスを指定します。Windowsでは`mcl.exe`を指定してください。
- `mcl.server.args`はLanguage Server起動時に実行ファイルへ渡す引数を指定します。既定値は`["lsp"]`です。
- `mcl.trace.server`はLanguage Server Protocolの通信ログを設定します。`messages`または`verbose`を選ぶとログを記録します。既定値は`off`です。

相対パスはWorkspace Folderが1つの場合にそのFolderを基準に解決され、Folderが0個または複数の場合はExtension Hostの作業ディレクトリを基準に解決されます。`${workspaceFolder}`はFolderが1つの場合だけ使えます。Language Serverは1つ起動し、複数のWorkspace Folderを処理します。

Language Serverの再起動にはコマンド`MCL: Restart Language Server`を実行します。出力ログを表示するには`MCL: Show Language Server Output`を実行し、`MCL Language Server`チャンネルを確認してください。

## Argo CD

[MCL Argo CD Plugin](https://github.com/manifest-configuration-language/argocd-plugin)はArgo CD Config Management Plugin SidecarとしてMCLプロジェクトを評価し、LifecycleイベントをArgo CD HookやSync Waveへ変換します。Applicationのソースディレクトリに`main.mcl`を置き、`plugin: {}`で自動検出できます。

Pluginの導入にはArgo CD v3.6.1が必要です。運用手順は[インストール](/integrations/argocd/installation/)、[設定](/integrations/argocd/configuration/)、[Lifecycle](/integrations/argocd/lifecycle/)、[OpenTelemetry](/integrations/argocd/observability/)、[セキュリティ](/integrations/argocd/security/)、[トラブルシューティング](/integrations/argocd/troubleshooting/)、[MCL SDKとLockの互換性](/integrations/argocd/mcl-versions/)を参照してください。

Argo CD PluginはManifestを生成するもので、Kubernetes APIへ直接適用しません。Sync、Diff、Health、Pruneなどの動作はArgo CDが管理します。
