# 利用者の受け入れ（招待から初回ログインまで） 受入テスト仕様書

| 項目 | 内容 |
| --- | --- |
| 対象 | 業務シナリオ: 管理者が新しい利用者を登録し、利用者が招待メールからパスワードを設定して使い始める（[ユーザー管理](../../../spec/feature/user-management.md)、[認証](../../../spec/feature/authentication.md)、[個人設定](../../../spec/feature/personal-settings.md)） |
| 対象要件 | [FR-USER-01・02・04・07](../../../requirement/app-base-features.md)、[FR-AUTH-01・04・11](../../../requirement/app-base-features.md)、[FR-DASH-01](../../../requirement/app-base-features.md)、[FR-LOG-01](../../../requirement/app-base-features.md)、[NFR-OPS-02](../../../requirement/app-base-features.md) |
| 参照した設計書 | 上の機能設計書、画面（[ユーザーの登録](../../../spec/screen/user-create.md)・[ユーザーの一覧](../../../spec/screen/user-list.md)・[ダッシュボード](../../../spec/screen/dashboard.md)・[監査ログ](../../../spec/screen/audit-log-list.md)） |
| 状態 | 作成中 |

## 前提条件

- 実施環境: devcontainer。`apps/` で `pnpm dev` を実行し、web（<http://localhost:3000>）と Mailpit が動いていること。
- 使用するアカウント: テスト用の管理者（CLI で招待し、パスワードを設定済み）。
- 事前に用意するデータ: 新しい利用者の架空のユーザー名とメールアドレス（例: 「受入 花子」・`uat-hanako@example.com`）。

## テストケース

| テスト ID | 観点 | 対象要件 | 前提条件 | 手順 | 期待結果 |
| --- | --- | --- | --- | --- | --- |
| UAT-user-onboarding-001 | 業務の流れ | FR-USER-02、NFR-OPS-02 | 管理者でログインしている | 1. 管理者設定 > ユーザーで「登録」を押す<br>2. 新しい利用者のユーザー名・メールアドレスを入力し、ロール「一般」で登録する<br>3. Mailpit を開く | 手順 2 で一覧に戻り、新しい利用者が「招待中」で表示される。手順 3 で新しい利用者あての招待メールが届いている |
| UAT-user-onboarding-002 | 業務の流れ | FR-AUTH-01、FR-AUTH-04、FR-AUTH-11 | UAT-user-onboarding-001 のあと | 1. 招待メールのリンクを開く<br>2. 新しい利用者のメールアドレスとパスワードを入力して設定する<br>3. ログイン画面で、メールアドレスと設定したパスワードでログインし、メールで届いた確認コードを入力する | 手順 2 でログイン画面に移動し、設定できたことが表示される。手順 3 でダッシュボードに移動し、「ようこそ、（ユーザー名） さん」と「はじめてのログインです」が表示される |
| UAT-user-onboarding-003 | 業務の流れ | FR-USER-01 | UAT-user-onboarding-002 のあと | 1. 管理者でユーザーの一覧を開き、新しい利用者を検索する | 状態が「有効」になり、前回のログイン日時が表示されている |
| UAT-user-onboarding-004 | 業務の流れ | FR-LOG-01 | UAT-user-onboarding-003 のあと | 1. 管理者設定 > 監査ログを開く | 管理者の「ユーザーの登録」と、新しい利用者の「招待の受諾」「ログイン」「確認コードの検証」が記録されている |
| UAT-user-onboarding-005 | 業務の流れ | FR-USER-04 | 登録したが、利用者が招待メールを見落とした（届いたメールを使わない） | 1. 管理者で別の利用者を登録する<br>2. その利用者の編集を開き、「招待を再送」を押す<br>3. 新しい招待メールからパスワードを設定し、ログインする | 手順 3 でログインできる。最初の招待メールのリンクでは設定できない |

## 要確認事項

| No | 内容 | 回答 |
| --- | --- | --- |
