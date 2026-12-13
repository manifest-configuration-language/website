---
title: "Lifecycle"
---

# Lifecycle

`include`先の出力も同じentryのBundleに含まれます。Chartが返すListを`update`で変更した場合も、元のArtifactのLifecycle情報を利用します。プロジェクトの`group = "bootstrap"`は所有者を区別する区分であり、各Artifactの`bootstrap`イベントとは別です。

Lifecycle付きArtifactをCreate、Update、Delete操作としてMCLにレンダリングし、各document referenceを使ってLifecycleとManifestを対応付けます。CreateとUpdateで`main`のResource集合と各Resourceの内容が一致しない場合は、Manifest生成に失敗します。例えばHelmの`.Release.IsInstall`で通常Resourceを初回だけ出力することはできません。Argo CDは初回も更新時も同じ望ましい状態を同期するためです。`allow-empty`でもこの検査は無効になりません。

| MCL Lifecycle | Argo CD出力 |
| --- | --- |
| `bootstrap` | 通常Resource、mainより前のSync Wave |
| `before.create`、`before.update` | `PreSync` |
| `after.create`、`after.update` | `PostSync` |
| `before.delete` | `PreDelete` |
| `after.delete` | `PostDelete` |
| `verify` | 既定では出力しない。`include-verify: 'true'`の場合は`PostSync` |
| `before.rollback`、`after.rollback` | 既定ではエラー。v0.2.0以降は[`ignore-rollback-hooks`](/integrations/argocd/configuration/#rollback-hookの扱い)でRollbackイベントだけを除外可能 |

`before-next-run`、`on-success`、`on-failure`を`BeforeHookCreation`、`HookSucceeded`、`HookFailed`へ変換します。MCL Hook Priorityは`argocd.argoproj.io/sync-wave`へ設定します。HookのAnnotationに既存値がある場合、MCLが出す値と一致しなければエラーです。

複数のLifecycle phaseから同じArgo CD Hookを生成する場合、Cleanup Policyの集合はすべてのphaseで一致する必要があります。順序だけが異なる指定は許可します。空の集合と空でない集合は区別します。Cleanupが空で削除ポリシーのAnnotationがない場合、Argo CDは既定の`BeforeHookCreation`を適用します。

同じ`lifecycle.withIdentity`のキーを使うArtifactは、操作をまたいでも同じKubernetesリソースを指す必要があります。APIグループ、Kind、Namespace、`name`または`generateName`が変わる場合や、`name`と`generateName`を切り替える場合はManifest生成に失敗します。同じ名前付きリソースには、異なる論理キーを割り当てられません。

Hook Resourceでは`metadata.name`の代わりに`metadata.generateName`を指定できます。MCLはHook Lifecycleが付いたResourceに限って`generateName`を許可し、通常Resourceでは安定したIdentityとして`metadata.name`を要求します。生成名Hookには`lifecycle.withIdentity`で論理キーを設定してください。同じArtifactにはCreateやUpdateをまたいで同じキーを指定し、別々のHookには異なるキーを指定します。キーがない場合はManifest生成に失敗します。Argo CDは同じ同期・同じPhaseで共通の接尾辞を付けます。APIグループ、Kind、解決後のNamespaceが同じ別のHookで`generateName`のprefixを共有できるのは、変換後のPhaseが重ならないときだけです。例えば`before.create`と`before.update`は両方ともPreSyncになるので、別のJobとして実行したい場合はprefixを変えます。論理キーやWaveを変えるだけでは名前の衝突を防げません。完了したJobの削除には`HookSucceeded`などを使えます。生成名Hookでは`before-next-run`を指定できません。Argo CDの`BeforeHookCreation`は既存の`metadata.name`を持つHookを削除するため、Syncごとに新しい名前が付くHookでは以前のJobを特定できません。

```mcl verify snapshot=argocd-migration-hook expect=empty,lifecycle.artifacts.0.events.0=before.create,lifecycle.artifacts.0.wait=true
import "std:lifecycle" as lifecycle

let migrationJob =
  apiVersion: "batch/v1"
  kind: "Job"
  metadata:
    generateName: "database-migration-"
  spec:
    template:
      spec:
        restartPolicy: "Never"
        containers:
          - name: "migration"
            image: "busybox:1.37.0"
            command:
              - "echo"
              - "migrate"

let options: lifecycle.AttachOptions =
  events:
    - "before.create"
    - "before.update"
  priority: 0
  wait: true
  cleanup:
    - "on-success"
let migrationHook = lifecycle.withIdentity(
  lifecycle.attach(migrationJob, options),
  "database-migration",
)
emit migrationHook
```

Bootstrap PriorityはBootstrap同士の順序付けに使います。プラグインは各PriorityをArgo CD Waveへそのまま加算せず、すべての通常ResourceのWaveより前になる連続したWaveへ割り当てます。通常Resourceの最小WaveがArgo CDで扱える最小値の場合など、前のWaveを確保できない入力は明確なエラーになります。

Argo CDはSync PhaseをSync Waveより先に実行します。そのため、通常Resourceとして適用する`bootstrap`は、どのWaveを指定しても`PreSync` Hookより先には実行できません。同じApplicationにBootstrap ResourceとPreSync Hookがある場合は、実行順序を保証できないため生成を失敗させます。この検査はResourceに既に付いているArgo CDやHelmのPreSync相当のAnnotationにも適用します。Bootstrap Resource自体をHookにする指定も拒否します。CRDなどのBootstrap Resourceと、それに依存するHookは別Applicationに配置してください。CRDをHookにすると通常ResourceのTrackingやPruneの動作が変わるため、プラグインはCRDをHookへ変換しません。

Argo CDはHookの実行完了とSync Wave間でResource Healthを待ちます。MCL Lifecycleで`wait: false`を指定してこの待機を無効化する意味をArgo CDへ変換できないため、`bootstrap`またはHookイベントに`wait: false`が設定されている場合は生成を失敗させます。`main` Resourceの待機とSync状態はArgo CDの標準動作に従います。

Argo CDはSelective SyncでSync Hookを実行しません。`PreDelete`と`PostDelete`はApplication削除時のHookであり、通常のPruneでは実行されません。Hook Cleanupの実際の削除タイミングはArgo CDのHook動作に従います。
