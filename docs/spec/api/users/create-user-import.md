# CSV での登録

## 概要

CSV で読み込んだ行を確かめ直してから、全員をまとめて登録し、1 人ずつ招待メールを送る API です。登録したユーザーの状態は `invited` になります。
[ユーザー管理](../../feature/user-management.md#csv-でユーザーをまとめて登録する)の CSV での登録で使います。

## メソッド・パス

`POST /user-imports`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 必要（`Authorization: Bearer <セッショントークン>`） |
| ロール | admin |
| リソース単位の制限 | なし |

- `normal` が呼んだら 403（`PERMISSION_DENIED`）を返す。

## リクエスト

### ヘッダー

| 項目名 | 必須 | 説明 |
| --- | --- | --- |
| Authorization | ○ | `Bearer <セッショントークン>` |
| X-Client-IP | － | クライアントの IP アドレス（監査ログに使う） |
| X-Client-User-Agent | － | クライアントの User-Agent（監査ログに使う） |

### パスパラメータ

なし

### クエリパラメータ

なし

### ボディ

[CSV での登録の確認](create-user-import-validation.md)と同じ。

## レスポンス

ステータス: 201

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| users | array\<object\> | 登録したユーザー（項目は [ユーザーの一覧](list-users.md) の要素と同じ。行の順） |
| invitationFailures | array\<object\> | 招待メールを送れなかった人。`{ "line": 行番号, "id": ユーザー ID, "email": メールアドレス }`。全員に送れたら空 |

```json
{
  "users": [
    {
      "id": "k3m9x2p7q4w8r1t5y6z0",
      "name": "佐藤 花子",
      "email": "hanako@example.com",
      "role": "normal",
      "status": "invited",
      "isMfaEnabled": false,
      "hasAvatar": false,
      "avatarUpdatedAt": null,
      "lastLoginAt": null,
      "createdAt": "2026-12-11T09:00:00Z",
      "updatedAt": "2026-12-11T09:00:00Z"
    }
  ],
  "invitationFailures": []
}
```

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| VALIDATION_ERROR | 400 | 行に誤りがある（[CSV での登録の確認](create-user-import-validation.md)と同じ）。何も登録しない |

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> auth{セッションが有効}
    auth -->|いいえ| e401[401 UNAUTHENTICATED]
    auth -->|はい| role{ロールが admin}
    role -->|いいえ| e403[403 PERMISSION_DENIED]
    role -->|はい| valid{"行に誤りがない<br/>（確認の API と同じ）"}
    valid -->|いいえ| e400[400 VALIDATION_ERROR]
    valid -->|はい| tx["1 つのトランザクションで、行ごとに<br/>users にユーザーを作り（invited）<br/>auth_tokens に招待のトークンを作り<br/>監査ログ user_creation（source: csv）を記録する"]
    tx --> uq{メールアドレスの一意制約の違反}
    uq -->|はい| rollback["すべて取り消して<br/>400 VALIDATION_ERROR（already_used）"]
    uq -->|いいえ| send[コミットしたあと、1 人ずつ招待メールを送る]
    send --> ok[201 登録したユーザーと、送れなかった人]
```

1. セッションとロール（`admin`）を確かめる。
2. 行を確かめる（[CSV での登録の確認](create-user-import-validation.md)と同じ）。誤りがあれば 400 を返し、何も登録しない。
3. 1 つのトランザクションで、行の順に次を行う（[ユーザーの登録](create-user.md)と同じ内容）。
   - [users](../../db/tables/users.md) にユーザーを作る（`status = 'invited'`）。
   - [auth_tokens](../../db/tables/auth_tokens.md) に招待のトークンを作る（期限 72 時間）。
   - 監査ログに `user_creation`（`success`、対象 `user`、`detail`: `{ role, source: "csv" }`）を記録する。
   - 確かめてから登録するまでの間に、ほかの管理者が同じメールアドレスを登録したとき（一意制約の違反）は、すべて取り消して 400（`already_used`）を返す。
4. コミットしたあと、1 人ずつ招待メールを送る。送れなかった人はログに出し（メールアドレスは出さない）、`invitationFailures` に入れる。登録は取り消さない。
5. 201 で、登録したユーザーと送れなかった人を返す。

読み書きするテーブル: [users](../../db/tables/users.md)（作成）、[auth_tokens](../../db/tables/auth_tokens.md)（作成）、[audit_logs](../../db/tables/audit_logs.md)（作成）

## 関連

- 機能: [ユーザー管理](../../feature/user-management.md#csv-での登録)
- 画面: [CSV で登録](../../screen/user-import.md)
- API: [CSV での登録の確認](create-user-import-validation.md)、[ユーザーの登録](create-user.md)、[招待の再送](create-user-invitation.md)
