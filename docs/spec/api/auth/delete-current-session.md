# ログアウト

## 概要

今のセッションを無効にする API です。[認証](../../feature/authentication.md)の機能のログアウトで使います。

## メソッド・パス

`DELETE /sessions/current`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 必要（`Authorization: Bearer <セッショントークン>`） |
| ロール | admin、normal |
| リソース単位の制限 | 呼び出したセッションだけを無効にする（セッションの ID は受け取らない） |

## リクエスト

### ヘッダー

| 項目名 | 必須 | 説明 |
| --- | --- | --- |
| Authorization | ○ | `Bearer <セッショントークン>` |
| X-Client-IP | － | クライアントの IP アドレス（[ログイン](create-session.md)と同じ） |
| X-Client-User-Agent | － | クライアントの User-Agent（[ログイン](create-session.md)と同じ） |

### パスパラメータ

なし

### クエリパラメータ

なし

### ボディ

なし

## レスポンス

ステータス: 204

ボディなし

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| なし | | |

- セッションがすでに期限切れ・無効のときは 401（`UNAUTHENTICATED`）を返す。web はどちらの場合も Cookie を消してログイン画面に移動させる。

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> auth{セッションが有効}
    auth -->|いいえ| e401[401 UNAUTHENTICATED]
    auth -->|はい| del[sessions の deleted_at に現在を入れる]
    del --> log["監査ログ logout（success）を記録する"]
    log --> ok[204]
```

1. セッションを確かめる。
2. [sessions](../../db/tables/sessions.md) の `deleted_at` に現在を入れる。
3. 監査ログに `logout`（`success`）を記録する。

読み書きするテーブル: [sessions](../../db/tables/sessions.md)（更新）、[audit_logs](../../db/tables/audit_logs.md)（作成）

## 関連

- 機能: [認証](../../feature/authentication.md)
- 画面: [ログイン後の共通レイアウト](../../screen/layout.md)
