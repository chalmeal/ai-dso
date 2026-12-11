# アカウントの管理（異動・退職） 受入テスト仕様書

| 項目 | 内容 |
| --- | --- |
| 対象 | 業務シナリオ: 管理者が、利用者の異動（ロール・メールアドレスの変更）と退職（無効化）に合わせてアカウントを管理し、記録を確かめる（[ユーザー管理](../../../spec/feature/user-management.md)、[ログ](../../../spec/feature/logs.md)） |
| 対象要件 | [FR-USER-01](../../../requirement/app-base-features.md)、[FR-USER-03](../../../requirement/app-base-features.md)、[FR-USER-05](../../../requirement/app-base-features.md)、[FR-USER-06](../../../requirement/app-base-features.md)、[NFR-SEC-05](../../../requirement/app-base-features.md)、[FR-LOG-02](../../../requirement/app-base-features.md)、[FR-LOG-04](../../../requirement/app-base-features.md)、[FR-LOG-05](../../../requirement/app-base-features.md)、[NFR-OPS-03](../../../requirement/app-base-features.md) |
| 参照した設計書 | 上の機能設計書、画面（[ユーザーの一覧](../../../spec/screen/user-list.md)・[ユーザーの編集](../../../spec/screen/user-edit.md)・[監査ログ](../../../spec/screen/audit-log-list.md)・[イベントログ](../../../spec/screen/event-log-list.md)）、[バッチ](../../../spec/batch/cleanup-expired-auth-data.md) |
| 状態 | 作成中 |

## 前提条件

- 実施環境: devcontainer。`apps/` で `pnpm dev` を実行し、web（<http://localhost:3000>）と Mailpit が動いていること。
- 使用するアカウント: テスト用の管理者 X、テスト用の一般ユーザー A（パスワード設定済み）。
- 一般ユーザー A は、別のブラウザ（またはシークレットウィンドウ）でログインしておく。

## テストケース

| テスト ID | 観点 | 対象要件 | 前提条件 | 手順 | 期待結果 |
| --- | --- | --- | --- | --- | --- |
| UAT-account-administration-001 | 業務の流れ | FR-USER-01、FR-USER-03、NFR-SEC-05 | 一般ユーザー A が管理の担当に異動した | 1. 管理者 X でユーザーの一覧を開き、一般ユーザー A を検索して編集を開く<br>2. ロールを「管理者」にして保存する<br>3. 一般ユーザー A のブラウザで画面を操作し、ログインし直す | 手順 2 で保存できる。手順 3 で一度ログイン画面に移動し、ログインし直すとサイドバーに「管理者設定」が表示される |
| UAT-account-administration-002 | 業務の流れ | FR-USER-03 | UAT-account-administration-001 のあと。一般ユーザー A のメールアドレスが変わった | 1. 管理者 X で一般ユーザー A のメールアドレスを新しいアドレスに変えて保存する<br>2. Mailpit を見る<br>3. 一般ユーザー A が新しいアドレスでログインする | 手順 2 で変更前のアドレスに変更の通知が届いている。手順 3 でログインできる |
| UAT-account-administration-003 | 業務の流れ | FR-USER-05 | 管理者 X でログインしている | 1. 管理者 X 自身の編集を開く | ロールと状態を変えられない（自分自身を管理者から外したり、無効にしたりできない） |
| UAT-account-administration-004 | 業務の流れ | FR-USER-03、FR-USER-06、NFR-SEC-05 | 一般ユーザー A が退職する。一般ユーザー A がログインしている | 1. 管理者 X で一般ユーザー A の状態を「無効」にし、確認ダイアログで「無効にする」を押す<br>2. 一般ユーザー A のブラウザで画面を操作する<br>3. 一般ユーザー A でログインする | 手順 2 でログイン画面に移動する。手順 3 でログインできない |
| UAT-account-administration-005 | 業務の流れ | FR-LOG-02 | UAT-account-administration-004 のあと | 1. 管理者 X で監査ログを開き、操作の種類に「ユーザーの更新」を選んで検索する<br>2. 各行を押す | ロールの変更・メールアドレスの変更・無効化の 3 件が表示される。詳細に変更した項目と、ロール・状態の変更前後が表示される |
| UAT-account-administration-006 | 業務の流れ | FR-LOG-04、FR-LOG-05、NFR-OPS-03 | | 1. `pnpm --filter backend batch:cleanup` を実行する（本番では毎日自動で実行される）<br>2. 管理者 X で管理者設定 > イベントログを開く | 手順 2 で `cleanup-expired-auth-data` の実行が「成功」で表示され、削除した件数の概要が表示される |

## 要確認事項

| No | 内容 | 回答 |
| --- | --- | --- |
