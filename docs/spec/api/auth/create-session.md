# ログイン

## 概要

メールアドレスとパスワードで利用者を認証する API です。[認証](../../feature/authentication.md)の機能のログインで使います。
MFA が必要な利用者には確認コードをメールで送り、仮トークンを返します。MFA が不要な利用者には、セッションを作ってセッショントークンを返します。

## メソッド・パス

`POST /sessions`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 不要（ログインする前の利用者が呼ぶため） |
| ロール | なし |
| リソース単位の制限 | なし |

## リクエスト

### ヘッダー

| 項目名 | 必須 | 説明 |
| --- | --- | --- |
| X-Client-IP | － | クライアントの IP アドレス。web が付ける。設定 `TRUST_CLIENT_IP_HEADER=true` のときだけ信用する |
| X-Client-User-Agent | － | クライアントの User-Agent（512 文字で切る）。web が付ける |

### パスパラメータ

なし

### クエリパラメータ

なし

### ボディ

| 項目名 | 型 | 必須 | 入力チェック | 説明 |
| --- | --- | --- | --- | --- |
| email | string | ○ | 1〜254 文字 | メールアドレス。英小文字に正規化して照合する。形式のチェックはしない（形式の違いでアカウントの有無を推測させないため。形式が違えば認証の失敗として扱う） |
| password | string | ○ | 1〜128 文字 | パスワード |

```json
{
  "email": "user@example.com",
  "password": "<password>"
}
```

## レスポンス

ステータス: 200（MFA が必要な場合）

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| mfaRequired | boolean | `true` |
| challengeToken | string | 仮トークン。web が `__Host-mfa` Cookie に入れる。ブラウザのレスポンスのボディには出さない |
| challengeExpiresAt | string | 仮トークンの有効期限（10 分後） |
| maskedEmail | string | 確認コードの送り先のメールアドレスの一部を伏せたもの |

```json
{
  "mfaRequired": true,
  "challengeToken": "<token>",
  "challengeExpiresAt": "2026-12-10T09:10:00Z",
  "maskedEmail": "u***@example.com"
}
```

ステータス: 200（MFA が不要な場合）

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| mfaRequired | boolean | `false` |
| sessionToken | string | セッショントークン。web が `__Host-session` Cookie に入れる。ブラウザのレスポンスのボディには出さない |
| sessionExpiresAt | string | セッションの絶対期限（12 時間後） |

```json
{
  "mfaRequired": false,
  "sessionToken": "<token>",
  "sessionExpiresAt": "2026-12-10T21:00:00Z"
}
```

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| UNAUTHENTICATED | 401 | アカウントがない・パスワードが違う・無効・招待中・ロック中（理由を区別せず、同じメッセージを返す） |
| RATE_LIMITED | 429 | 同じ IP アドレスから 15 分で 50 回を超えた。`Retry-After` ヘッダーを付ける |

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> rate{IP アドレスの回数制限<br/>（15 分で 50 回）を超えている}
    rate -->|はい| e429[429 RATE_LIMITED]
    rate -->|いいえ| valid{入力（必須・長さ）が正しい}
    valid -->|いいえ| e400[400 VALIDATION_ERROR]
    valid -->|はい| find[users をメールアドレスで探す<br/>（見つからないときもダミーのハッシュで検証する）]
    find --> ok{ユーザーがいて、状態が active で、<br/>ロック中でなく、パスワードが正しい}
    ok -->|いいえ| pw{ユーザーがいて、<br/>パスワードが違う}
    pw -->|はい| cnt[failed_login_count を 1 増やす<br/>（10 回に達したら locked_until に 15 分後を入れる）]
    pw -->|いいえ| flog
    cnt --> flog["監査ログ login（failure）を記録する"]
    flog --> e401[401 UNAUTHENTICATED]
    ok -->|はい| reset[failed_login_count を 0、<br/>locked_until を NULL にする]
    reset --> mfa{MFA が必要<br/>（MFA_REQUIRED=true または is_mfa_enabled）}
    mfa -->|はい| ch[使っていない login のチャレンジを無効にし、<br/>mfa_challenges に新しいチャレンジを作る]
    ch --> send[確認コードをメールで送る]
    send --> sent{送信に成功した}
    sent -->|いいえ| e500[500 INTERNAL_ERROR]
    sent -->|はい| slog1["監査ログ login（success）を記録する"]
    slog1 --> r1["200 mfaRequired: true（仮トークン）"]
    mfa -->|いいえ| ses[sessions にセッションを作り、<br/>users.last_login_at を更新する]
    ses --> slog2["監査ログ login（success）を記録する"]
    slog2 --> r2["200 mfaRequired: false（セッショントークン）"]
```

1. IP アドレスごとの回数制限を確かめる。
2. 入力（必須・長さ）を確かめる。メールアドレスの形式は確かめない（形式が違えば、手順 4 で認証の失敗になる）。
3. メールアドレスで [users](../../db/tables/users.md) を探す（`deleted_at IS NULL`）。見つからないときもダミーのハッシュでパスワードを検証し、処理時間の差を小さくする。
4. ユーザーがいない、状態が `active` でない、ロック中（`locked_until > 現在`）、パスワードが違う、のいずれかなら失敗とする。
   - ユーザーがいてパスワードが違うときは `failed_login_count` を 1 増やし、10 回に達したら `locked_until` に 15 分後を入れる。
   - 監査ログに `login`（`failure`、`detail.reason`）を記録し、401 を返す。
5. 成功したら `failed_login_count` を 0 に戻し、`locked_until` を NULL にする。
6. MFA が必要か判定する（設定 `MFA_REQUIRED=true`、または `is_mfa_enabled = true`）。
   - 必要な場合: そのユーザーの使っていない `login` のチャレンジを無効にし、[mfa_challenges](../../db/tables/mfa_challenges.md) に新しいチャレンジ（仮トークンのハッシュ、確認コードの HMAC、期限 10 分）を作り、確認コードをメールで送る。メールの送信に失敗したら、ログに出して 500 を返す（仮トークンは返さない）。成功したら監査ログに `login`（`success`）を記録し、仮トークンを返す。
   - 不要な場合: [sessions](../../db/tables/sessions.md) にセッションを作る（`previous_login_at` に更新前の `users.last_login_at` を入れる）。`users.last_login_at` を現在に更新する。監査ログに `login`（`success`）を記録し、セッショントークンを返す。

読み書きするテーブル: [users](../../db/tables/users.md)（読み・更新）、[sessions](../../db/tables/sessions.md)（作成）、[mfa_challenges](../../db/tables/mfa_challenges.md)（作成・更新）、[audit_logs](../../db/tables/audit_logs.md)（作成）

## 関連

- 機能: [認証](../../feature/authentication.md)
- 画面: [ログイン](../../screen/login.md)
- API: [確認コードの検証](create-mfa-verification.md)、[確認コードの再送](create-mfa-code.md)
