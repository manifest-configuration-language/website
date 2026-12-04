---
title: "エディターとデプロイ"
---

MCL CLI、VS Code拡張、Argo CD Pluginを組み合わせて、ローカル開発からManifest生成まで利用できます。

## VS Code

[MCL for Visual Studio Code](https://github.com/manifest-configuration-language/vscode)は`.mcl`ファイルのSyntax HighlightingとLanguage Server機能を提供します。診断、補完、定義への移動、Rename、ドキュメント整形を利用するには、MCL CLIをインストールして`mcl`コマンドをPATHから実行できるようにしてください。CLIの場所やLanguage Serverの引数は拡張設定で変更できます。

拡張のインストール、設定、コマンド、開発手順は[VS Code拡張のREADME](https://github.com/manifest-configuration-language/vscode#readme)を参照してください。

`mcl.server.path`にはPATH上の実行ファイル名または絶対パスを指定できます。相対パスはWorkspace Folderが1つの場合にそのFolderを基準に解決され、Folderが0個または複数の場合はExtension Hostの作業ディレクトリを基準に解決されます。`${workspaceFolder}`はFolderが1つの場合だけ使えます。Language Serverは1つ起動し、複数のWorkspace Folderを処理します。Windowsでは`mcl.exe`のパスを指定してください。

## Argo CD

[MCL Argo CD Plugin](https://github.com/manifest-configuration-language/argocd-plugin)はArgo CD Config Management Plugin SidecarとしてMCLプロジェクトを評価し、LifecycleイベントをArgo CD HookやSync Waveへ変換します。Applicationのソースディレクトリに`main.mcl`を置き、`plugin: {}`で自動検出できます。

Pluginの導入にはArgo CD v3.6.1が必要です。運用手順は[インストール](/integrations/argocd/installation/)、[設定](/integrations/argocd/configuration/)、[Lifecycle](/integrations/argocd/lifecycle/)、[OpenTelemetry](/integrations/argocd/observability/)、[セキュリティ](/integrations/argocd/security/)、[トラブルシューティング](/integrations/argocd/troubleshooting/)、[MCL SDKとLockの互換性](/integrations/argocd/mcl-versions/)を参照してください。

Argo CD PluginはManifestを生成するもので、Kubernetes APIへ直接適用しません。Sync、Diff、Health、Pruneなどの動作はArgo CDが管理します。
