# system（システムテスト仕様書）

システムテストの仕様書を置くディレクトリです。1 機能につき 1 ファイルを作成します。
記載ルールは [../conventions.md](../conventions.md) を参照してください。

## テスト仕様書一覧

| ファイル | 対象機能 | 対象要件 | 状態 |
| --- | --- | --- | --- |
| [authentication.md](authentication.md) | [認証](../../../spec/feature/authentication.md) | FR-AUTH-01〜13、NFR-SEC-01〜08（認証に関わるもの） | 作成中 |
| [personal-settings.md](personal-settings.md) | [個人設定](../../../spec/feature/personal-settings.md)（共通レイアウト・ダッシュボードを含む） | FR-DASH-01、FR-LAYOUT-01〜06、FR-SETTINGS-01〜06 | 作成中 |
| [user-management.md](user-management.md) | [ユーザー管理](../../../spec/feature/user-management.md) | FR-USER-01〜07、NFR-SEC-05（ユーザーの無効化・ロールの変更） | 作成中 |
| [logs.md](logs.md) | [ログ](../../../spec/feature/logs.md)（サンプルバッチを含む） | FR-LOG-01〜05、NFR-OPS-03 | 作成中 |
