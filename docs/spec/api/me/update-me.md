# ユーザー名の変更（本人）

## 概要

ログインしている本人のユーザー名を変える API です。[個人設定](../../feature/personal-settings.md)の基本情報で使います。

## メソッド・パス

`PATCH /me`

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

| 項目名 | 型 | 必須 | 入力チェック | 説明 |
| --- | --- | --- | --- | --- |
| name | string | ○ | 前後の空白を取り除いたあとで 1〜50 文字。制御文字は不可 | ユーザー名 |

- `name` 以外の項目（メールアドレス・ロールなど）が含まれていたら `VALIDATION_ERROR` を返す（変えてはいけない項目を受け付けない）。

```json
{
  "name": "山田 太郎"
}
```

## レスポンス

ステータス: 200

[ログイン中のユーザーの取得](get-me.md)と同じ形。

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
    auth -->|はい| valid{ユーザー名が正しい}
    valid -->|いいえ| e400[400 VALIDATION_ERROR]
    valid -->|はい| tx["同じトランザクションで<br/>users の name を更新し<br/>監査ログ profile_update（success）を記録する"]
    tx --> ok[200 本人の情報]
```

1. セッションを確かめる。
2. 入力（ユーザー名）を確かめる。正しくなければ 400（`VALIDATION_ERROR`）を返す。
3. 同じトランザクションで、[users](../../db/tables/users.md) の `name` を更新し、監査ログに `profile_update`（`success`）を記録する。
4. 200 で本人の情報（[GET /me](get-me.md) と同じ形）を返す。

読み書きするテーブル: [users](../../db/tables/users.md)（更新）、[audit_logs](../../db/tables/audit_logs.md)（作成）

## 関連

- 機能: [個人設定](../../feature/personal-settings.md#基本情報)
- 画面: [基本情報](../../screen/settings-profile.md)
