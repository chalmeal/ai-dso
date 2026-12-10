# パスワード再発行の申請

## 概要

パスワードを忘れた利用者が、再設定のリンクをメールで受け取るための API です。
登録の有無にかかわらず、同じ応答を返します。[認証](../../feature/authentication.md)の機能のパスワード再発行で使います。

## メソッド・パス

`POST /password-reset-requests`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 不要（パスワードを忘れてログインできない利用者が呼ぶため） |
| ロール | なし |
| リソース単位の制限 | メールは、入力されたメールアドレスのユーザーがいて状態が `active` のときだけ、そのアドレスに送る |

## リクエスト

### ヘッダー

| 項目名 | 必須 | 説明 |
| --- | --- | --- |
| X-Client-IP | － | クライアントの IP アドレス（[ログイン](create-session.md)と同じ） |
| X-Client-User-Agent | － | クライアントの User-Agent（[ログイン](create-session.md)と同じ） |

### パスパラメータ

なし

### クエリパラメータ

なし

### ボディ

| 項目名 | 型 | 必須 | 入力チェック | 説明 |
| --- | --- | --- | --- | --- |
| email | string | ○ | メールアドレスの形式、254 文字以内 | メールアドレス。英小文字に正規化する |

```json
{
  "email": "user@example.com"
}
```

## レスポンス

ステータス: 202（登録の有無・メールを送ったかどうかにかかわらず同じ）

ボディ: 空のオブジェクト

```json
{}
```

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| RATE_LIMITED | 429 | 同じ IP アドレスから 15 分で 10 回を超えた。`Retry-After` ヘッダーを付ける |

- 形式の誤りは `VALIDATION_ERROR`（400）を返す。形式だけのチェックなので、アカウントの有無は分からない。

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> rate{IP アドレスの回数制限<br/>（15 分で 10 回）を超えている}
    rate -->|はい| e429[429 RATE_LIMITED]
    rate -->|いいえ| valid{入力（必須・長さ・<br/>メールアドレスの形式）が正しい}
    valid -->|いいえ| e400[400 VALIDATION_ERROR]
    valid -->|はい| find[users をメールアドレスで探す]
    find --> can{ユーザーがいて、状態が active で、<br/>同じメールアドレスへの送信が<br/>1 時間に 3 回未満}
    can -->|はい| tok[使っていない password_reset の<br/>トークンを無効にし、<br/>auth_tokens に新しいトークンを作る]
    tok --> mail[再設定のリンクをメールで送る<br/>（応答とは切り離して行う）]
    mail --> slog["監査ログ password_reset_request（success）を記録する"]
    can -->|いいえ| nlog["監査ログ password_reset_request（success、<br/>detail.reason に送らなかった理由）を記録する"]
    slog --> ok["202（登録の有無にかかわらず同じ応答）"]
    nlog --> ok
```

1. IP アドレスごとの回数制限を確かめる。
2. 入力（必須・長さ・メールアドレスの形式）を確かめる。形式だけのチェックなので、アカウントの有無は分からない。
3. メールアドレスで [users](../../db/tables/users.md) を探す（`deleted_at IS NULL`）。
4. ユーザーがいて状態が `active` で、同じメールアドレスへの送信が 1 時間に 3 回未満なら、次を行う。
   - そのユーザーの使っていない `password_reset` のトークンを無効にする（`deleted_at` を入れる）。
   - [auth_tokens](../../db/tables/auth_tokens.md) に新しいトークン（期限 30 分）を作る。
   - `<APP_BASE_URL>/password/reset#token=<トークン>` のリンクをメールで送る。処理時間で登録の有無が分からないよう、メールの送信は応答と切り離して行う。
5. 監査ログに `password_reset_request`（`success`）を記録する。ユーザーがいれば `actor_user_id` に入れ、いなければ NULL とする。メールを送らなかった理由（ユーザーがいない・状態・回数）は `detail.reason` に入れる。
6. 202 を返す。

読み書きするテーブル: [users](../../db/tables/users.md)（読み）、[auth_tokens](../../db/tables/auth_tokens.md)（作成・更新）、[audit_logs](../../db/tables/audit_logs.md)（作成）

## 関連

- 機能: [認証](../../feature/authentication.md#パスワード再発行初回パスワード設定)
- 画面: [パスワード再発行の申請](../../screen/password-forgot.md)
- API: [パスワード再設定](create-password-reset.md)
