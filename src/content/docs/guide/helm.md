---
title: "Helm Chart"
sidebar:
  order: 2
---

`helm.render`はChartを評価してBundleを返します。ローカルChartを使う場合は、Chartのファイルをプロジェクト内に置き、MCLファイルからの相対パスを指定します。

```mcl verify snapshot=guide-helm-1 fixture=helm-local expect=0.data.image-tag=1.2.3
import "std:helm" as helm

let renderOptions =
  values:
    image:
      tag: "1.2.3"
  namespace: "production"
  operation: "update"
  revision: 4
  kubeVersion: "v1.34.0"
  apiVersions:
    - "apps/v1"

let resources = helm.render("charts/api", renderOptions)
emit resources
```

Chartの分岐を特定のKubernetesバージョンや追加APIに合わせるときは`kubeVersion`と`apiVersions`を指定します。Chartの`values.schema.json`は指定した`values`を検証します。`operation`と`revision`はHelm Release contextへ渡します。

## 出力の再現性

`render`、`check`、`diff`、`explain`、`update`は、ChartがHelmの乱数関数を呼び出した場合に同じ入力で2回レンダリングします。Manifest出力が一致しなければテンプレート名を示して失敗し、一致すれば最初の出力を使います。乱数関数を呼び出してもManifest出力が変わらないChartは通常どおり利用できます。

再現性の検査を無効にする場合は、各コマンドに`--allow-nondeterministic-output`を指定します。最初の出力を返しますが、その出力をレンダリングcacheには保存しません。この検査は乱数による分岐など、すべての実行の再現性を証明するものではありません。`lookup`は明示的なResource Snapshotを使い、`now`は固定時刻を指定した場合のみ使えます。DNS、環境変数、現在時刻への暗黙アクセスは無効です。

## リモートChart

HTTPS ChartアーカイブまたはOCI Chartを使う場合は、`source`とChartの`version`を指定してから`mcl update`を実行します。更新時に取得したChartは`mcl.lock`と`.mcl/cache/`へ記録され、通常の評価ではキャッシュを使います。認証が必要なRegistryには対応していません。

HTTPSのHelm Repositoryを使う場合は、URL・Chart名・固定バージョンを1つのMapにまとめます。アーカイブのURLを自分で組み立てる必要はありません。

```mcl fragment
import "std:helm" as helm

let chart =
  repository: "https://charts.external-secrets.io"
  chart: "external-secrets"
  version: "2.12.0"

let options =
  releaseName: "external-secrets"
  namespace: "external-secrets"

emit each helm.render(chart, options)
```

`mcl update --all`は`index.yaml`から該当バージョンを解決し、ダウンロード先とSHA-256をlockに記録します。`latest`や範囲指定は使えません。`mcl fetch --all --locked`は記録済みのURLとdigestを使い、通常のrenderでindexを再解決しません。空のYAML文書はChart出力から除外されます。

## 静的なHelmfileを共有する

初期構築用のHelmfileと定常運用のMCLでChartのURL、バージョン、valuesを二重管理しないために、リリース名とnamespaceで選択できます。

```mcl fragment
import "std:helm" as helm

let release = helm.releaseFromHelmfile("./helmfile.yaml", "agent", "monitoring")
emit each helm.render(release.source, release.options)
```

`release.source`はChartの取得元、`release.options`はrelease名・namespace・valuesなどを含むMapです。Goテンプレートを実行する機能ではありません。依存をロックした後、`mcl export helmfile helmfile.yaml --output-dir ./out`でロック済みアーカイブを参照するHelmfileを生成できます。

## ローカルChartをオフラインで持ち出す

`Chart.lock`も同梱subchartもないローカルChartでは、`Chart.yaml`にHTTPSまたはOCIのリポジトリと固定バージョンを記述できます。MCLは`mcl.lock`から依存を解決します。次のコマンドは元のChartを変更せず、`charts/<名前>-<バージョン>.tgz`に検証済みのアーカイブを出力します。

```sh
mcl export chart ./charts/api --output-dir ./out/api
```

どちらのexportも事前に依存をロックして取得し、空の出力先を指定します。`helm dependency update`は実行しません。`Chart.lock`があるのに必要なsubchartが同梱されていない場合は、単独exportの前に`helm dependency build`で用意します。

詳しくは[標準関数の仕様](/reference/functions/)、[ロックファイルの更新](/reference/cli/#update)を参照してください。
