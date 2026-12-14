# アイコンの削除（本人）

## 概要

ログインしている本人のアイコンの画像を削除する API です。削除したあとは、画面にユーザー名の頭文字を表示します。
[個人設定](../../feature/personal-settings.md)の基本情報で使います。

## メソッド・パス

`DELETE /me/avatar`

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

ステータス: 204

ボディなし

- アイコンを設定していないときも 204 を返す（結果が同じため）。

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
    auth -->|はい| has{アイコンを設定している}
    has -->|いいえ| ok1[204]
    has -->|はい| tx["同じトランザクションで<br/>users の avatar_image・avatar_content_type を NULL にし<br/>監査ログ avatar_deletion（success）を記録する"]
    tx --> ok2[204]
```

1. セッションを確かめる。
2. アイコンを設定していなければ、何もせずに 204 を返す。
3. 設定していれば、同じトランザクションで [users](../../db/tables/users.md) の `avatar_image`・`avatar_content_type` を NULL にし、監査ログに `avatar_deletion`（`success`）を記録する。
4. 204 を返す。

読み書きするテーブル: [users](../../db/tables/users.md)（更新）、[audit_logs](../../db/tables/audit_logs.md)（作成）

## 関連

- 機能: [個人設定](../../feature/personal-settings.md#アイコン)
- 画面: [基本情報](../../screen/settings-profile.md)
- API: [アイコンの設定](update-my-avatar.md)
