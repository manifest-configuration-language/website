---
title: "CLI"
sidebar:
  order: 6
---

## CLI

各コマンドの構文、オプション、サブコマンドの一覧は[生成されたCLIリファレンス](../cli-commands/)を参照してください。このページでは、コマンドの動作とMCL固有の制約を説明します。

### プロジェクト全体の操作

最寄りの`mcl.toml`に[entryとvariant](/guide/project-configuration/)を宣言したプロジェクトでは、ファイル名の代わりに`--all`を使います。別のディレクトリからは`--project-dir k8s`のように、`mcl.toml`のあるディレクトリを指定します。

```sh
mcl entries --all --format json
mcl update --all
mcl fetch --all --locked
mcl check --all --jobs 2
mcl lint --all --jobs 2
mcl render --all --variant west --output-dir snapshots
mcl diff --all --from ../base/k8s --to ./k8s --format json
```

- `entries`はファイルの評価やネットワーク接続をせずに対象を一覧にします。JSONにはparameterも含まれるため、inventoryには秘密情報を書かないでください。
- `--variant`は対象の絞り込みです。名前が一致しない場合は失敗します。`--all`にentryのパスや任意のparameter上書きを組み合わせることはできません。
- `update`で依存とSchemaを解決し、`fetch --locked`で別環境に復元します。`check`では同じvariant・groupの所有者、参照、Ruleも検証します。`--jobs`は並列評価数の上限です。
- `render --all`では`--output-dir`が必要です。通常の出力は`<出力先>/<variant>/<entryの相対パスから.mclを除いた部分>.yaml`です。variantなしでは`_default`、`--format json`では拡張子`.json`を使います。Lifecycle出力は同じ階層のディレクトリにphaseごとのファイルと`lifecycle.json`を保存します。
- `diff --all`では2つのプロジェクトを比較し、Resourceの追加・削除・所有者の移動などを確認できます。変更のあったフィールドを示し、Secretの値を表示しません。

`mcl fmt --check .`や`mcl fmt -w .`はディレクトリ以下のMCLソースを対象にします。entry以外のモジュールやinclude先を含めて整形できます。

### 組み込みScope情報

MCLはKubernetes APIサーバーに接続せず、kubeconfigも読み込みません。組み込みKindとBundle内CRD、[プロジェクトのSchema](/guide/project-configuration/#crd-schema)からscopeを判定します。未知のResourceでは宣言されたnamespaceを重複判定と`diff`の識別情報に使います。

### `render`

Kubernetes向け出力ではArtifact直下のListを拒否します。各Resourceを個別に出力する場合は`emit each values`を使います。

`mcl render <file>`はファイルを解析・評価し、`main` phaseのArtifactをYAMLで標準出力に書き込みます。`--format json`を指定するとArtifactをJSON配列として出力します。JSON内の整数とDecimalは元の数値表現を保ちます。`apiVersion`、`kind`、`metadata.name`から識別できるResourceは、scopeが分かる場合にscopeに応じたnamespace検査と重複検査を行います。scopeが分からないResourceも出力でき、重複検査ではAPI group、Kind、宣言されたnamespace、nameを使います。重複キーにAPI versionは含めません。Bundle内にあるCRDは`spec.group`、`spec.names.kind`、`spec.names.plural`、`spec.scope`からResource descriptorを作ります。CRDの`spec.group`、`spec.names.kind`、`spec.names.plural`は空にできません。`spec.scope`は`Namespaced`または`Cluster`を指定し、その他の値はレンダリングエラーになります。Namespaced Resourceはnamespace省略時に`default`を使い、Cluster-scoped Resourceは`metadata.namespace`を指定するとエラーになります。`apiVersion`、`kind`、`metadata.name`などの識別情報を持たない一般的なYAML値は、Resource重複検査の対象外です。`mcl render --phase <event> <file>`は指定したLifecycle eventのArtifactを出力します。phase内ではpriorityの昇順で出力します。`mcl render --operation <name> --output-dir <directory> <file>`は操作に必要なYAMLファイルと`lifecycle.json`を出力先ディレクトリに書き込み、指定した操作種別をHelm Chartの評価にも適用します。`--format json`を併用すると、各phaseファイルをJSON配列として出力し、拡張子を`.json`にします。`lifecycle.json`の`documents`はJSON配列内の1始まりのArtifact位置を参照します。操作名は`create`、`update`、`delete`、`rollback`、`verify`です。`mcl render --operation`を使う場合、`helm.render`の`operation`指定はCLIの操作種別で上書きされます。出力先ディレクトリが空なら初回生成します。既存の出力先は`.mcl-manifest.json`と生成ファイルの内容を照合し、MCLが管理していないファイルや変更された生成ファイルがある場合は置換しません。`lifecycle.json`の`artifacts`各要素には`documents`配列があり、Artifactが出力されるphaseファイル名と、そのファイル内の1始まりの位置を記録します。複数のLifecycle eventで出力されるArtifactには参照が複数記録されます。参照順は固定ファイル順、各ファイル内のphase順、phase内のpriority順です。`index`はBundle内の0始まりのArtifact位置を示します。ファイルの生成前に入力を評価し、評価またはレンダリングに失敗した場合は出力先を変更しません。

同じBundleにCRDがあればそのscopeで検査します。Kubernetesプロジェクトでは未解決のSchemaを残さないよう、Chartに含まれないCRDの取得元を設定してください。scopeが分かるCluster-scoped Resourceは`metadata.namespace`を指定できません。

### Runtime parameters

エントリーモジュールでは、`param name: Type [= default]`で実行時parameterを宣言します。parameterには型が必要です。defaultを省略したparameterは実行時に値を渡す必要があり、defaultを指定したparameterはCLIから値を上書きできます。parameter宣言は型定義の後、通常の定義と`emit`より前に置きます。import先のモジュールでは宣言できません。

`mcl render`、`mcl check`、`mcl explain`、`mcl diff`、`mcl update`、`mcl fetch`は、`--parameter name=<JSON value>`と`--parameter-file path.json`を受け付けます。JSON文字列を渡す場合は引用符を含め、例として`--parameter cluster='"production"'`を指定します。parameter fileはトップレベルがJSON objectのファイルです。複数のparameterとparameter fileを指定できますが、同じ名前を複数回渡すとエラーになります。宣言されていないparameter名もエラーになります。渡された値は宣言した型に適合する必要があります。複数クラスタ用のアプリケーションでは、アプリ側のdeployment recordでclusterとfeature profileを対応付け、ApplicationSetはprofile名をparameterとして指定できます。

```mcl fragment
param cluster: String

let configMap =
  apiVersion: "v1"
  kind: "ConfigMap"
  metadata:
    name: cluster

emit configMap
```

```sh
mcl check main.mcl --parameter cluster='"production"'
```

### `check`

`mcl check <file>`は構文解析と値の評価を行い、ArtifactをYAMLへ出力できる値か検証します。分かるscopeに基づいてResourceの重複とnamespace指定を検査し、scope不明のResourceは宣言されたnamespaceを使って重複を検査します。ファイルを変更せず、Manifestも出力しません。`mcl check --operation <name> <file>`は指定した操作向けに評価し、`render --operation`と同じHelm Release contextを検証します。操作名は`create`、`update`、`delete`、`rollback`、`verify`です。

### `explain`

`--phase`は対象Lifecycle phaseを選び、`--operation`は指定した操作用にBundleを評価します。省略時のphaseは`main`で、`--namespace default`はnamespace省略のNamespaced Resourceにも一致します。

`mcl explain --api-version <version> --kind <kind> --name <name> [--namespace <namespace>] [--path <json-pointer>] <file>`は、指定した識別子に一致するArtifactを1つ選び、JSON Pointerで指定した値をYAMLとソース位置で表示します。`--namespace`を省略するとnamespaceを絞り込みません。`--path`を省略または空文字にするとResource全体を選びます。JSON Pointerでは`~0`と`~1`を解釈し、Listの添字には0始まりの整数を指定します。一致するArtifactがない場合や複数ある場合はエラーになります。`--parameter-file`はファイル名と位置を示し、同じ行にある別の値を含むソース全文は表示しません。選んだフィールドの値自体は出力されるため、機密値の閲覧やログへの保存に注意してください。

表示するソース位置には、選択したMapフィールドのキー位置と値の位置、および評価時に保持された由来位置を含めます。Source Map APIは各出力値とkeyについてMCLの合成元、Kustomize入力または変換元、Helm式またはfallback範囲を分類し、Helm式が複数回出力された場合の回数と曖昧な対応を示します。由来情報は式の全依存関係を表しません。Helmのテンプレート構造と出力YAMLの対応を一意に再構成できない場合は、曖昧な由来としてテンプレート範囲を関連付けます。

### `diff`

`--operation <name>`を指定すると、before/afterの両方を同じ操作Contextで評価します。組み込みscope情報と各Bundle内CRDから判定したscopeでBundleを検証します。

`mcl diff <before-file> <after-file>`は二つのMCLファイルを評価し、Bundle内のResource追加・削除、フィールド追加・削除・変更、Lifecycle変更を表示します。ResourceはAPI group、`kind`、namespace、nameで対応付けます。MCLがNamespacedと判定したResourceでは省略したnamespaceを`default`として扱い、Cluster-scoped Resourceではnamespaceをidentityから除外します。scopeが不明なResourceでは宣言されたnamespaceを使います。`generateName`を使うHookなど、安定したリソース名を持たないArtifactは`lifecycle.withIdentity`のキーで対応付けます。同じキーの重複はエラーです。どちらの識別情報も持たない場合はBundle内の位置で対応付けます。

変更前後でKubernetes SchemaのList定義が一致する場合、map Listはキー、set Listは要素の集合、atomic ListはList全体で比較します。対応する定義がない場合や照合できない場合は添字で比較します。MapのフィールドはJSON Pointer形式で表示します。

### `lint`

複数のファイルを同時に指定できます。`--deny-warnings`は警告が一件以上ある場合に非0で終了します。

`mcl lint <file>`は構文解析と静的参照解析を行い、`emit`、`validate`、exportされた宣言から到達できない`let`、`fn`、`type`、`rule`、import aliasを警告します。参照関係を推移的に辿り、間接的に使われる定義も使用済みとして扱います。警告には定義名のソース範囲と`MCLW001`コードを表示します。警告だけの場合は終了コード0を返します。Adapterを実行せず、Manifest出力の検証も行いません。

### `fmt`

`--check`は整形結果と元ファイルが異なる場合に非0で終了します。

`mcl fmt <file>`は構文を検証し、コメントを保ったまま2スペースのインデントに整形して標準出力に書き込みます。複数行の関数呼び出しで各引数に末尾カンマがない場合は構文エラーを返します。`mcl fmt -w <file>`は入力ファイルを置き換えます。`--check`と`--write`（`-w`）は併用できません。併用するとファイルを書き換える前に終了します。

### `update`

`mcl update`は、指定したエントリーファイルから参照されるHTTPS Manifest、Schema、HTTPSまたはOCI Helm Chart、固定commitのGit sourceを取得し、プロジェクトの`mcl.lock`を更新します。引数を省略すると、現在のディレクトリの`main.mcl`だけが対象です。

複数のファイルやディレクトリをまとめて指定することもできます。例として、`mcl.toml`のあるディレクトリから、次のどちらかを実行します。

```sh
mcl update apps
mcl update apps/api/main.mcl apps/web/main.mcl
```

ディレクトリを指定すると、その配下の`main.mcl`を再帰的に探します。`.git`と`.mcl`の配下には入らず、探索中にシンボリックリンクをたどりません。対象がないディレクトリ、別の`mcl.toml`を含むサブディレクトリ、異なるプロジェクトルートをまたぐ入力はエラーになります。

各ファイルは同じパラメーターで個別に評価され、すべて成功したときだけ依存を1つのロックにまとめて保存します。個別の更新や`--variant`による絞り込みではほかのentryの依存を維持します。不要な依存を取り除くには全対象の`mcl update --all`を実行します。既定では全Lifecycle操作を評価します。`--operation create`などで絞り込む場合は、ほかの操作でだけ使う依存がないか確認してください。

ロックにはMCL、Go、Helm、Kustomize API、kyamlのバージョンとビルドのVCS revision・modified状態も記録します。これらは生成環境の記録で、ツールチェーンの違いだけを理由に評価を拒否することはありません。コンテンツのdigestは初回取得元の真正性を保証しないため、更新時に取得元とロックの差分を確認してください。[外部依存の接続制限](/guide/dependencies/#ネットワーク制限)も適用されます。

### `fetch`

`mcl fetch --locked`は、指定したファイルやディレクトリで必要な依存を`mcl.lock`の記録に従って取得し、digestを検証してキャッシュします。ロックは書き換えません。個別に取得するときは入力を1つ以上指定します。ディレクトリの探索範囲とプロジェクトルートの制約は`update`と同じです。

```sh
mcl fetch --locked apps
mcl check apps/api/main.mcl
mcl render apps/web/main.mcl
```

既定では通常の評価で使う依存だけを取得します。操作ごとに依存が異なる場合は、`--operation create --operation delete`のように必要な操作を指定してください。

### `export helmfile`と`export chart`

`mcl export helmfile helmfile.yaml --output-dir ./out`は、[静的なHelmfile](/guide/helm/#静的なhelmfileを共有する)とlockを使って、ローカルChartアーカイブを参照するHelmfileを生成します。Chartのバージョンを再解決する操作ではありません。

ローカルChartを別の環境へ持ち出す場合は`mcl export chart ./charts/agent --output-dir ./out/agent`を使います。`mcl.lock`とキャッシュにある検証済みの依存アーカイブを含めて出力します。どちらも空の出力先を指定してください。

### `lsp`

`mcl lsp`は標準入出力を使ってLanguage Server Protocolを提供します。依存ファイルの変更通知に対応するクライアントでは、読み込んだファイルの変更や、見つからなかったファイルの作成に応じて診断を更新します。初期化、完全同期、範囲付き増分同期、ファイルのオープン・変更・クローズ、文書全体のformatting要求に対応し、構文エラー、評価エラー、未使用定義の警告を診断として送信します。未定義参照と一部の型不一致は式の範囲を診断し、import先で起きた評価エラーはimport先のURIへ送信します。`with:`合成で値が型またはSchemaに適合しない場合は、上書き値を主位置にし、上書き前の値とネストしたMapの合成元、patch Mapを関連情報として表示します。開いているローカルMCLモジュールは保存前の内容でimport評価し、文書の変更・クローズ時に他の開いている文書の診断も再計算します。未使用定義の警告は定義名の範囲と`MCLW001`コードを持ちます。補完では同じファイル内の`let`、`type`、`rule`、`fn`定義とimport aliasを候補として表示します。関数パラメーター、ラムダパラメーター、`for`式のループ変数は有効範囲内で補完候補になり、定義ジャンプも宣言位置を示します。同じファイルで定義したSchema型またはimportしたexport Schema型が注釈されたMapでは、カーソル位置のネスト階層に対応するJSON Schemaの`properties`を補完候補にし、入力済みのフィールドを候補から除きます。ローカルChartとロック済みHTTPS・OCI Chartの`values.schema.json`は`helm.render`の`options.values`内で補完に使います。HTTPS・OCI Chartでは`mcl.lock`と`.mcl/cache/sha256/`の既存データだけを使い、補完要求中にChartやSchemaを取得しません。Chart archive内の相対JSON Schema参照は同じarchiveのファイルから解決し、archive外の参照は取得しません。Manifest Map内に文字列リテラルの`apiVersion`と`kind`がある場合は、Kustomize/kyaml組み込みResourceのOpenAPI Schemaからネストしたフィールドを補完します。同じMCLソースにリテラルで記述したCRDがある場合は、そのserved versionの`openAPIV3Schema`から同じBundle内のCustom Resourceを補完します。変数参照や計算式から組み立てたCRD Schemaは補完に使いません。組み込みSchemaも同じソース内のCRD Schemaも使えない場合は、明示的なJSON Schemaによる補完を使います。定義ジャンプでは同じファイル内の`let`、`type`、`rule`、`fn`に加え、importしたexport済みの`let`、`type`、`rule`、`fn`を参照位置から宣言位置へ移動できます。関数パラメーター、ラムダパラメーター、`for`式のループ変数にも移動できます。名前変更では、ローカル束縛と同一ファイル内の`let`、`fn`、`rule`、`type`を参照箇所とともに変更できます。exportされた`let`、`fn`、`rule`、`type`はプロジェクト内の定義とimport経由の参照をまとめて変更します。Schema field Renameは型注釈が省略された別名や関数戻り値から推論できる参照も扱い、import indexで収集した複数文書を一括変更します。

### `completion`

`mcl completion <bash|zsh|fish|powershell>`は指定したshell向けの補完scriptを標準出力に生成します。Bashでは現在のshell sessionで次を実行します。

```sh
source <(mcl completion bash)
```

Zshでは補完scriptを`fpath`内の`_mcl`ファイルとして保存します。Fishでは`~/.config/fish/completions/mcl.fish`に保存します。PowerShellでは`mcl completion powershell`の出力を`$PROFILE`に追加します。
