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

`kubeVersion`と`apiVersions`は必須です。Chartが参照するKubernetesのバージョンと追加APIを明示します。Chartの`values.schema.json`は指定した`values`を検証します。`operation`と`revision`はHelm Release contextへ渡します。

## 出力の再現性

`render`、`check`、`diff`、`explain`、`update`は、ChartがHelmの乱数関数を呼び出した場合に同じ入力で2回レンダリングします。Manifest出力が一致しなければテンプレート名を示して失敗し、一致すれば最初の出力を使います。乱数関数を呼び出してもManifest出力が変わらないChartは通常どおり利用できます。

再現性の検査を無効にする場合は、各コマンドに`--allow-nondeterministic-output`を指定します。最初の出力を返しますが、その出力をレンダリングcacheには保存しません。この検査は乱数による分岐など、すべての実行の再現性を証明するものではありません。`lookup`は明示的なResource Snapshotを使い、`now`は固定時刻を指定した場合のみ使えます。DNS、環境変数、現在時刻への暗黙アクセスは無効です。

## リモートChart

HTTPS ChartアーカイブまたはOCI Chartを使う場合は、`source`とChartの`version`を指定してから`mcl update`を実行します。更新時に取得したChartは`mcl.lock`と`.mcl/cache/`へ記録され、通常の評価ではキャッシュを使います。認証が必要なRegistryや、Helm Repository名からのChart解決には対応していません。

詳しくは[標準関数の仕様](../reference/functions/)、[ロックファイルの更新](../reference/cli/#update)を参照してください。
