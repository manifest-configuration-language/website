---
title: "インストール"
---

# インストール

Argo CD v3.6.1のrepo-serverへCMP Sidecarを追加します。イメージはリリースタグまたは検証済みのマルチアーキテクチャDigestで固定してください。リリースイメージはGHCRで公開し、署名、SBOM、Provenanceを添付します。

以下の例の`<release>`は、[CLIと同じMCL SDKを組み込んだPlugin](/integrations/argocd/mcl-versions/)の公開タグに置き換えてください。旧構文の`lifecycle.attach`を使っている場合は、Pluginの更新に合わせて`std:lifecycle`を明示的にimportし、オプションを[`lifecycle.AttachOptions`](/integrations/argocd/lifecycle/)にまとめてください。

Helm Chartを使う場合は`repoServer.extraContainers`へSidecarを追加し、共有ソケットと独立した一時領域をマウントしてください。SidecarのUIDは999で実行します。

```yaml
repoServer:
  volumes:
    - name: mcl-tmp
      emptyDir:
        sizeLimit: 4Gi
  extraContainers:
    - name: mcl
      image: ghcr.io/manifest-configuration-language/argocd-plugin:<release>
      imagePullPolicy: IfNotPresent
      command: ["/var/run/argocd/argocd-cmp-server"]
      securityContext:
        runAsNonRoot: true
        runAsUser: 999
        runAsGroup: 999
        readOnlyRootFilesystem: true
        allowPrivilegeEscalation: false
        capabilities:
          drop: [ALL]
        seccompProfile:
          type: RuntimeDefault
      volumeMounts:
        - name: var-files
          mountPath: /var/run/argocd
        - name: plugins
          mountPath: /home/argocd/cmp-server/plugins
        - name: mcl-tmp
          mountPath: /tmp
      env:
        - name: ARGOCD_EXEC_TIMEOUT
          value: 10m
        - name: MCL_CACHE_DIRECTORY
          value: /tmp/mcl-cache
configs:
  params:
    server.repo.server.timeout.seconds: "660"
    controller.repo.server.timeout.seconds: "660"
```

[Kustomizeのサンプル](https://github.com/manifest-configuration-language/argocd-plugin/tree/main/examples/install/kustomize)はArgo CDのリモートBaseを参照するため、ビルド環境にGitが必要です。既にArgo CDを管理している場合は、既存overlayの`kustomization.yaml`に次のPatchを追加し、[Kustomize Patch](https://github.com/manifest-configuration-language/argocd-plugin/blob/main/examples/install/kustomize/argocd-repo-server-patch.yaml)を参照してください。

```yaml
patches:
  - path: argocd-repo-server-patch.yaml
```

Patchはrepo-server DeploymentにSidecarとサイズ上限付きの専用`/tmp` volumeを追加します。SidecarはUID 999、Read-only Root Filesystem、Capabilitiesなし、`RuntimeDefault` seccompで動作します。Argo CD Helm Chartの`copyutil` Init Containerが`var-files` volumeへ配置する`/var/run/argocd/argocd-cmp-server`からCMP Serverを起動します。インストール時は`copyutil` Init Containerを維持してください。プラグイン設定はイメージ内の`/home/argocd/cmp-server/config/plugin.yaml`にあります。

Sidecarでは`ARGOCD_EXEC_TIMEOUT=10m`を設定し、`MCL_CACHE_DIRECTORY=/tmp/mcl-cache`を依存Cacheに使います。専用`/tmp` volumeの`sizeLimit`はCacheと一時ファイルの合計上限です。実際の依存量に合わせてサイズを調整してください。

CMPのコマンドタイムアウトは既定90秒、Application ControllerとRepo ServerのRPC timeoutは既定60秒です。MCLの評価上限10分を使うには、Helm Valuesの`configs.params`で`server.repo.server.timeout.seconds`と`controller.repo.server.timeout.seconds`を10分より長い秒数に設定してください。例として660秒を使います。Sidecar、Repo Server、Application Controllerの設定を揃えないと、MCLのContext deadline前にArgo CDが実行を終了します。

`argocd.argoproj.io/manifest-generate-paths`による再調整の最適化をCMPで有効にする場合は、Helm Valuesの`configs.params`へ次を追加します。この設定はArgo CD全体に適用されるため、各CMP Applicationに入力ファイル一覧のAnnotationも設定してください。

```yaml
configs:
  params:
    reposerver.plugin.use.manifest.generate.paths: "true"
```

Applicationのソースディレクトリで`mcl-argocd inputs`を実行し、出力を`argocd.argoproj.io/manifest-generate-paths`へ設定します。Argo CD v3.6.1はAnnotationに記載された個々のパスだけをCMPへ送らず、パスから決まる共通ディレクトリ以下を送ります。MCLのimportや依存を追加した場合は、コマンドを再実行してAnnotationを更新してください。古い一覧に新しい入力が含まれないと、変更時にApplicationの再調整が行われず、古いManifestが残ることがあります。詳しい例は[設定](/integrations/argocd/configuration/#入力ファイル追跡)を参照してください。

## Application

ソースディレクトリに`main.mcl`を配置すればPlugin名の自動検出を使えます。プラグインは常に`main.mcl`を読み込みます。`parameter-files`にはソースディレクトリ内のJSONファイル名を配列で指定し、`parameters`には型を保持したJSONオブジェクト文字列を指定します。

MCLの外部依存は`mcl.lock`に記録されたDigestを使って取得します。依存Lockを更新する変更は通常のソース変更としてレビューし、Argo CDのManifest生成中にLockを更新しません。
