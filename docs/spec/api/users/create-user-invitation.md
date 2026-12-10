# 招待の再送

## 概要

管理者が、招待中のユーザーに招待メールを送り直す API です。前の招待のリンクは使えなくなります。
[ユーザー管理](../../feature/user-management.md)の編集画面で使います。

## メソッド・パス

`POST /users/{userId}/invitations`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 必要（`Authorization: Bearer <セッショントークン>`） |
| ロール | admin |
| リソース単位の制限 | なし（admin はすべてのユーザーを扱える）。削除済み（`deleted_at` が NULL でない）のユーザーは対象にしない |

- `normal` が呼んだら 403（`PERMISSION_DENIED`）を返す。

## リクエスト

### ヘッダー

| 項目名 | 必須 | 説明 |
| --- | --- | --- |
| Authorization | ○ | `Bearer <セッショントークン>` |
| X-Client-IP | － | クライアントの IP アドレス（[ログイン](../auth/create-session.md)と同じ） |
| X-Client-User-Agent | － | クライアントの User-Agent（[ログイン](../auth/create-session.md)と同じ） |

### パスパラメータ

| 項目名 | 型 | 必須 | 入力チェック | 説明 |
| --- | --- | --- | --- | --- |
| userId | string | ○ | 英小文字と数字の 20 文字（[users](../../db/tables/users.md).user_id） | ユーザー ID |

### クエリパラメータ

なし

### ボディ

なし

## レスポンス

ステータス: 201

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| invitationEmailSent | boolean | `true` |
| expiresAt | string | 新しい招待のリンクの有効期限（72 時間後） |

```json
{
  "invitationEmailSent": true,
  "expiresAt": "2026-12-13T09:00:00Z"
}
```

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| USER_NOT_INVITED | 409 | 状態が `invited` でない |

- ユーザーがいない・削除済みのときは 404（`NOT_FOUND`）を返す。
- メールの送信に失敗したときは、ログに出して 500（`INTERNAL_ERROR`）を返す（作ったトークンは残るが、リンクは誰にも届いていない）。

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> auth{セッションが有効}
    auth -->|いいえ| e401[401 UNAUTHENTICATED]
    auth -->|はい| role{ロールが admin}
    role -->|いいえ| e403[403 PERMISSION_DENIED]
    role -->|はい| valid{userId の形式が正しい}
    valid -->|いいえ| e400[400 VALIDATION_ERROR]
    valid -->|はい| find["users を user_id で探す（deleted_at IS NULL）"]
    find --> exists{ユーザーがいる}
    exists -->|いいえ| e404[404 NOT_FOUND]
    exists -->|はい| invited{"状態が invited"}
    invited -->|いいえ| e409[409 USER_NOT_INVITED]
    invited -->|はい| tx["同じトランザクションで<br/>使っていない招待のトークンを無効にし<br/>auth_tokens に新しいトークンを作り（期限 72 時間）<br/>監査ログ invitation_resend（success）を記録する"]
    tx --> send[コミットしたあと、招待メールを送る]
    send --> sent{送信に成功した}
    sent -->|いいえ| e500[ログに出し、500 INTERNAL_ERROR]
    sent -->|はい| ok["201 invitationEmailSent・expiresAt"]
```

1. セッションとロール（`admin`）を確かめる。
2. パスの `userId` の形式を確かめる。正しくなければ 400（`VALIDATION_ERROR`）を返す。
3. [users](../../db/tables/users.md) から `user_id` で対象を読む（`deleted_at IS NULL`）。いなければ 404（`NOT_FOUND`）、状態が `invited` でなければ 409（`USER_NOT_INVITED`）を返す。
4. 同じトランザクションで次を行う。
   - 使っていない招待のトークンを無効にし、[auth_tokens](../../db/tables/auth_tokens.md) に新しいトークン（期限 72 時間）を作る。
   - 監査ログに `invitation_resend`（`success`、対象 `user`）を記録する。
5. コミットしたあと、`<APP_BASE_URL>/password/setup#token=<トークン>` のリンクを招待メールで送る。送信に失敗したら、ログに出して 500（`INTERNAL_ERROR`）を返す。
6. 201 で `invitationEmailSent`・`expiresAt` を返す。

読み書きするテーブル: [users](../../db/tables/users.md)（読み）、[auth_tokens](../../db/tables/auth_tokens.md)（作成・更新）、[audit_logs](../../db/tables/audit_logs.md)（作成）

## 関連

- 機能: [ユーザー管理](../../feature/user-management.md#招待)
- 画面: [ユーザーの編集](../../screen/user-edit.md)
- API: [招待の受諾](../auth/create-invitation-acceptance.md)
