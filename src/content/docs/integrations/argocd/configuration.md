---
title: "設定"
---

# 設定

CMP Plugin名は`mcl`です。Applicationのsourceには`plugin: {}`を設定するか、`plugin.name: mcl`を指定します。`main.mcl`を検出条件に使い、再帰検索は行いません。

以下のPlugin Parametersを指定できます。

| 名前 | 形式 | 既定値 | 意味 |
| --- | --- | --- | --- |
| `cluster` | string | なし | プロジェクトのvariant名 |
| `parameter-files` | array | 空 | 読み込むJSONオブジェクトファイル |
| `parameters` | string | `{}` | MCLへ渡すJSONオブジェクト |
| `allow-empty` | string | `false` | 空Manifestを許可 |
| `include-verify` | string | `false` | `verify`イベントをPostSync Hookに含める |
| `ignore-rollback-hooks` | string | `false` | v0.2.0以降。`true`ならRollbackイベントを除外 |
| `kubernetes-version` | string | MCL既定値 | MCLの静的Kubernetes Schema検証に使うversion |

Parameter Announcementの既定値はArgo CDから実行時パラメータとして渡らないため、プラグインが既定値を適用します。重複キー、未知のPlugin Parameter、無効なJSONはエラーです。

`parameter-files`には、Applicationのソースディレクトリ内にある通常のファイルを相対パスで指定します。Symlinkも解決先がソースディレクトリ内なら使えます。解決後に同じパスになる指定は重複として拒否します。読み取り上限は1ファイルあたり16 MiB、合計64 MiBです。

## Rollback Hookの扱い

Argo CDに対応するPhaseがないため、既定ではRollback Hookを含むChartの生成に失敗します。Rollback処理を実行しなくても問題がない場合に限り、Plugin v0.2.0以降で次のように指定できます。

```yaml
spec:
  source:
    plugin:
      name: mcl
      parameters:
        - name: ignore-rollback-hooks
          string: 'true'
```

この設定は`generate`と`inputs`の両方でRollback操作の評価を省きます。Rollbackだけに指定したHookは出力されません。`pre-install,pre-rollback`を併記したHookは`pre-install`に対応するPreSyncとして残ります。Argo CDがRollback時の処理を代わりに実行するわけではありません。

## 複数の適用先から1つを選択する

[プロジェクト設定の例](/guide/project-configuration/)でwest用に生成するには、ソースを個別のentryディレクトリにして、`cluster`を文字列で指定します。

```yaml
spec:
  source:
    path: k8s/apps/worker
    plugin:
      name: mcl
      parameters:
        - name: cluster
          string: west
  destination:
    namespace: sample
```

最寄りの`mcl.toml`を基準に`apps/worker/main.mcl`と`west`の組を選びます。追加の入力はinventoryから取得します。未宣言の組、Applicationの出力先とinventoryで異なるnamespace、`parameters`や`parameter-files`での上書きはエラーです。Pluginは共有の`mcl.lock`を使い、対象アプリのためにプロジェクト全体をレンダリングしません。

`spec.source.plugin.env`や任意の`ARGOCD_ENV_*`はMCLの入力になりません。プロジェクトのentryを宣言しない場合、従来の環境変数による入力は明示的な`parameters`または`parameter-files`へ移してください。

CMPが受け取るtarには親の`mcl.toml`、`mcl.lock`、inventory、共有モジュール、include先、Schemaの出典、Chart valuesも含めてください。`manifest-generate-paths`を使う場合は、すべての入力が対象になることを確認します。ローカルで`.git`を含まない展開済みツリーを試す場合は、リポジトリルートからの相対パスを指定します。

```sh
cd k8s/apps/worker
ARGOCD_APP_SOURCE_PATH=k8s/apps/worker \
  ARGOCD_APP_PARAMETERS='[{"name":"cluster","string":"west"}]' \
  mcl-argocd generate
```

## 入力ファイル追跡

`mcl-argocd inputs`はMCL評価で読み込んだファイルと`parameter-files`をセミコロン区切りで出力します。このコマンドはUI Parameter Announcementではありません。出力は`argocd.argoproj.io/manifest-generate-paths`へ設定できます。Argo CDは相対パスをApplicationのsource pathから解決し、変更された入力に応じてApplicationの再調整を判断します。

`parameter-files`にSymlinkを含むパスを指定すると、指定したパス、その途中のSymlink、解決先のパスを入力一覧に含めます。

Argo CDのAnnotationは`;`を区切り文字に使うため、入力ファイルのpathに`;`が含まれる場合、`mcl-argocd inputs`は曖昧なpath一覧を出力せずエラーになります。その場合はファイル名を変更してください。

Argo CD v3.6.1でCMPへ送るファイルの範囲をAnnotationに基づいて調整するには、`reposerver.plugin.use.manifest.generate.paths`を有効にします。ただし、v3.6.1のrepo-serverはAnnotationに記載された個々のファイルだけを送らず、Annotationのパスから決まる共通ディレクトリ以下をCMPへ送ります。そのため、CMPへ届くファイルはAnnotationに列挙したファイルだけには限定されません。

```yaml
configs:
  params:
    reposerver.plugin.use.manifest.generate.paths: "true"
```

Applicationのソースディレクトリに移動し、生成時と同じPlugin Parametersを指定して実行します。例えばリポジトリ直下の`cluster.mcl`を`apps/worker/main.mcl`から読み込む場合は次のようになります。

```sh
cd apps/worker
ARGOCD_APP_PARAMETERS='[{"name":"parameter-files","array":["params.json"]}]' \
  ARGOCD_APP_SOURCE_PATH=apps/worker mcl-argocd inputs
```

`ARGOCD_APP_SOURCE_PATH`はリポジトリのルートからの相対パスです。明示した値を優先し、未指定なら親ディレクトリをたどってGit作業ツリーを検出します。Git管理情報のないコピーで親ディレクトリの入力を参照する場合は、この例のように明示してください。リポジトリ外の入力は指定できません。

出力例:

```text
../../cluster.mcl;../../mcl.lock;../../mcl.toml;main.mcl;params.json
```

この出力をApplicationのmetadataへ設定します。

```yaml
metadata:
  annotations:
    argocd.argoproj.io/manifest-generate-paths: ../../cluster.mcl;../../mcl.lock;../../mcl.toml;main.mcl;params.json
```

`mcl-argocd inputs`は`main.mcl`、Parameter file、評価で実際に読み込んだimportやChartなどのファイルを列挙します。Applicationのsource path外にある入力は`../`を含む相対パスで表示されます。新しいimportや依存を追加したときは、変更後のソースを使ってコマンドを再実行し、Application Annotationを更新してください。古いAnnotationに新しい入力が含まれないと、その入力の変更時に再調整が行われず、古いManifestが残ることがあります。

Argo CDの標準Sync Option、Diff、Resource Tracking、Health、Prune、Sync RetryはArgo CD側で設定します。プラグインはKubernetes APIを呼び出しません。
