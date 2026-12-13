---
title: "Renovate"
---

[共有プリセット](https://github.com/manifest-configuration-language/renovate-config)の`:mcl`だけを追加します。組織全体の自動マージ設定は取り込みません。

```json
{
  "extends": ["github>manifest-configuration-language/renovate-config:mcl"]
}
```

[Helm Repositoryの例](/guide/helm/#リモートchart)と同じく、`repository`、`chart`、`version`をこの順に、同じインデントで連続して記述します。値は文字列リテラル、インデントは2〜8スペースの偶数です。コメントや別のMapをまたいで組み合わせたり、計算式を評価したりはしません。

OCI Chartでは、トップレベルに次の2つの変数を続けて定義します。間に空行が1つ入っても構いません。`helm.render`の第1引数に`chart`を渡し、オプションの`version`には`chartVersion`を使います。取得元をコメントに重複して記述する必要はありません。

```mcl fragment
let chart = "oci://ghcr.io/example/charts/agent"

let chartVersion = "1.2.3"
```

`image`・`modelImage`・`reference`などに書いたDockerタグやdigest、`mcl.toml`の対応するGitHub URLなども検出します。これらの形式に当てはまらないバージョン変数は、取得元を直前のコメントで示します。

```mcl fragment
# renovate: datasource=docker depName=ghcr.io/example/charts/agent
let agentVersion = "1.2.3"
```

Helmfileやmiseなど他の形式のファイルにはRenovateの標準Managerを使います。プリセットはコマンドの実行を許可しません。依存を更新する場合は`mcl update --all`を実行して`mcl.lock`も同じ変更に含めてください。セルフホスト環境で自動化する場合は、信頼できる設定でバージョンを固定したコマンドだけを許可し、ブランチごとに一度、変更先をLockファイルに限定して実行します。
