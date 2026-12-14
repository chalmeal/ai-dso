# ログイン中のユーザーの取得

## 概要

ログインしている本人の情報を返す API です。[個人設定](../../feature/personal-settings.md)の基本情報、ログイン後の共通レイアウト（トップバーのアイコン・メニューの出し分け）、ダッシュボード（前回のログイン日時）で使います。

## メソッド・パス

`GET /me`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 必要（`Authorization: Bearer <セッショントークン>`） |
| ロール | admin、normal |
| リソース単位の制限 | 本人のデータのみ。セッションのユーザーを対象にし、ユーザー ID は受け取らない |

## リクエスト

### ヘッダー

| 項目名 | 必須 | 説明 |
| --- | --- | --- |
| Authorization | ○ | `Bearer <セッショントークン>` |
| X-Client-IP | － | クライアントの IP アドレス（[ログイン](../auth/create-session.md)と同じ） |
| X-Client-User-Agent | － | クライアントの User-Agent（[ログイン](../auth/create-session.md)と同じ） |

### パスパラメータ

なし

### クエリパラメータ

なし

### ボディ

なし

## レスポンス

ステータス: 200

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| id | string | ユーザー ID（[users](../../db/tables/users.md).user_id） |
| name | string | ユーザー名 |
| email | string | メールアドレス |
| role | string | ロール（`admin` / `normal`） |
| isMfaEnabled | boolean | 本人が MFA を有効にしているか |
| mfaRequired | boolean | 設定 `MFA_REQUIRED` の値（`true` なら全員に MFA を求める） |
| hasAvatar | boolean | アイコンを設定しているか |
| avatarUpdatedAt | string \| null | アイコンを最後に変えた日時（画像のキャッシュの切り替えに使う）。未設定は null |
| previousLoginAt | string \| null | 今のセッションより前の、最後のログイン日時。初めてのログインは null |
| passwordChangedAt | string \| null | パスワードを最後に設定・変更した日時 |

```json
{
  "id": "a1b2c3d4e5f6g7h8i9j0",
  "name": "山田 太郎",
  "email": "user@example.com",
  "role": "normal",
  "isMfaEnabled": false,
  "mfaRequired": true,
  "hasAvatar": true,
  "avatarUpdatedAt": "2026-12-01T00:00:00Z",
  "previousLoginAt": "2026-12-09T09:00:00Z",
  "passwordChangedAt": "2026-11-01T00:00:00Z"
}
```

- パスワードハッシュ・ログインの失敗回数・ロックの状態は返さない。

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| なし | | |

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> auth{セッションが有効}
    auth -->|いいえ| e401[401 UNAUTHENTICATED]
    auth -->|はい| readUser["users からセッションのユーザーを読む<br/>（avatar_image は読まない）"]
    readUser --> readSes[今のセッションの previous_login_at を読む]
    readSes --> ok[200 本人の情報]
```

1. セッションを確かめる（期限切れ・無効なら 401）。
2. [users](../../db/tables/users.md) からセッションのユーザーを読む（`avatar_image` は読まない。`hasAvatar` は `avatar_content_type IS NOT NULL` で判定する。`avatarUpdatedAt` は、アイコンが設定されていれば `users.updated_at` を返す）。
3. `previousLoginAt` は、今のセッションの [sessions](../../db/tables/sessions.md).previous_login_at から返す。
4. 200 で本人の情報を返す。

読み書きするテーブル: [users](../../db/tables/users.md)（読み）、[sessions](../../db/tables/sessions.md)（読み）

- 監査ログには記録しない（参照だけのため）。

## 関連

- 機能: [個人設定](../../feature/personal-settings.md)
- 画面: [基本情報](../../screen/settings-profile.md)、[ダッシュボード](../../screen/dashboard.md)、[ログイン後の共通レイアウト](../../screen/layout.md)
