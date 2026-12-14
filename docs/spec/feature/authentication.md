# 認証

## 概要

利用者がシステムにログインし、ログイン中の状態（セッション）を保ち、ログアウトするための機能です。次の機能を含みます。

- ログイン（メールアドレスとパスワード）
- 多要素認証（MFA）。登録されたメールアドレスに送る 6 桁の確認コードを入力する
- ログアウト
- パスワード再発行（メールのリンクから再設定する）
- 初回パスワード設定（招待メールのリンクから設定する。招待そのものは [ユーザー管理](user-management.md)）
- セッションの管理（期限と失効）

ASVS L2（V6 認証・V7 セッション管理）を満たすように設計します（[計画](../../plan/20261208_feat-apps-template/003-app-base-features.md)）。

## 対応する要件

[要件定義書: アプリケーションの基本機能](../../requirement/app-base-features.md) の FR-AUTH-01〜13、NFR-SEC-02〜08

## 利用者・ロール

| 操作 | admin | normal | ログインしていない利用者 | 備考 |
| --- | --- | --- | --- | --- |
| ログインする | ○ | ○ | － | ログインはログインしていない状態から始める。状態が `active` のユーザーだけ |
| 確認コードを入力する・再送する | ○ | ○ | － | パスワードの認証が通ったあと（仮トークンを持つとき）だけ |
| ログアウトする | ○ | ○ | － | |
| パスワード再発行を申請する | － | － | ○ | ログインしていない状態で行う |
| パスワードを再設定する | － | － | ○ | 再発行のメールのリンク（トークン）が必要 |
| 初回パスワードを設定する | － | － | ○ | 招待メールのリンク（トークン）が必要 |

## ユースケース

### ログイン

```mermaid
sequenceDiagram
    actor user as 利用者
    participant screen as 画面（web）
    participant api as API（backend）
    participant mail as メール
    user->>screen: メールアドレスとパスワードを入力する
    screen->>api: POST /sessions
    alt 認証に失敗（アカウントがない・パスワードが違う・無効・招待中・ロック中）
        api-->>screen: 401（理由を区別しない）
        screen-->>user: 「メールアドレスまたはパスワードが正しくありません」
    else 回数制限を超えた
        api-->>screen: 429
        screen-->>user: しばらくしてから試すよう表示する
    else MFA が必要
        api->>mail: 6 桁の確認コードを送る
        api-->>screen: 200（MFA が必要、仮トークン）
        screen-->>user: 多要素認証の画面を表示する
        user->>screen: 確認コードを入力する
        screen->>api: POST /mfa-verifications
        alt コードが正しい
            api-->>screen: 200（セッショントークン）
            screen-->>user: ダッシュボードを表示する
        else コードが違う・期限切れ
            api-->>screen: 400
            screen-->>user: エラーを表示する（5 回失敗したらログインからやり直し）
        end
    else MFA が不要
        api-->>screen: 200（セッショントークン）
        screen-->>user: ダッシュボードを表示する
    end
```

- ログインの前にログイン中のセッションがあれば、新しいセッションとは別に残す（別の端末からのログインと同じ扱い）。同じブラウザの古いセッショントークンは、新しいトークンで Cookie を上書きしたときに使われなくなり、期限で失効する。
- ログインの失敗・成功、確認コードの失敗・成功は、[監査ログ](logs.md)に記録する。

### 確認コードの再送

```mermaid
sequenceDiagram
    actor user as 利用者
    participant screen as 画面（web）
    participant api as API（backend）
    participant mail as メール
    user->>screen: 再送ボタンを押す
    screen->>api: POST /mfa-codes
    alt 前回の送信から 60 秒たっていない・再送が 3 回に達した
        api-->>screen: 429
        screen-->>user: 待つか、ログインからやり直すよう表示する
    else 再送できる
        api->>mail: 新しい確認コードを送る（前のコードは使えなくなる）
        api-->>screen: 200
        screen-->>user: 再送したことを表示する
    end
```

### ログアウト

```mermaid
sequenceDiagram
    actor user as 利用者
    participant screen as 画面（web）
    participant api as API（backend）
    user->>screen: トップバーのメニューから「ログアウト」を押す
    screen->>api: DELETE /sessions/current
    api-->>screen: 204（セッションを無効にする）
    screen-->>user: Cookie を消し、ログイン画面を表示する
```

### パスワード再発行

```mermaid
sequenceDiagram
    actor user as 利用者
    participant screen as 画面（web）
    participant api as API（backend）
    participant mail as メール
    user->>screen: メールアドレスを入力する
    screen->>api: POST /password-reset-requests
    opt メールアドレスのユーザーがいて、状態が active
        api->>mail: 再設定のリンクを送る（30 分有効）
    end
    api-->>screen: 202（登録の有無にかかわらず同じ応答）
    screen-->>user: 「登録されていれば、メールを送りました」
    user->>screen: メールのリンクを開き、新しいパスワードを入力する
    screen->>api: POST /password-resets（トークンと新しいパスワード）
    alt トークンが使える
        api-->>screen: 200（パスワードを変え、すべてのセッションを無効にする）
        screen-->>user: ログイン画面を表示する
    else トークンが期限切れ・使用済み・不正
        api-->>screen: 400
        screen-->>user: もう一度申請するよう表示する
    end
```

### 初回パスワード設定

```mermaid
sequenceDiagram
    actor user as 招待されたユーザー
    participant screen as 画面（web）
    participant api as API（backend）
    user->>screen: 招待メールのリンクを開き、メールアドレスとパスワードを入力する
    screen->>api: POST /invitation-acceptances（トークン・メールアドレス・パスワード）
    alt トークンが使え、メールアドレスが一致する
        api-->>screen: 200（パスワードを設定し、状態を active にする）
        screen-->>user: ログイン画面を表示する
    else トークンが期限切れ・使用済み・不正
        api-->>screen: 400（TOKEN_INVALID）
        screen-->>user: 管理者に招待の再送を依頼するよう表示する
    else メールアドレスが招待されたものと違う
        api-->>screen: 400（VALIDATION_ERROR）
        screen-->>user: 招待されたメールアドレスの入力を求める（入力し直せる）
    end
```

- 招待されたユーザーのメールアドレスも入力させ、照合する。リンク（トークン）を知っているだけでは設定できないようにするため。照合は大文字・小文字と前後の空白を区別しない。違っていてもトークンは使用済みにせず、入力し直せる。何度も試すことは、IP アドレスごとの回数制限（15 分に 20 回）で抑える。

- パスワードを設定したあと、自動ではログインさせない。ログイン画面から、パスワードと（必要なら）確認コードでログインさせる。

## 業務ルール

### ログイン

| ルール | 内容 |
| --- | --- |
| ログインの ID | メールアドレス（英小文字に正規化して照合する） |
| ログインできるユーザー | 状態が `active` で、ロック中でないユーザー |
| 失敗のときの応答 | アカウントがない・パスワードが違う・無効・招待中・ロック中のどれでも、同じメッセージと同じステータス（401）を返す。アカウントがないときもダミーのハッシュを検証し、処理時間の差を小さくする |
| アカウントのロック | 同じアカウントで 10 回続けて失敗したら、15 分ロックする。ロックの間は、正しいパスワードでもログインできない。ログインに成功したら、失敗回数を 0 に戻す |
| IP アドレスごとの回数制限 | 同じ IP アドレスからのログイン・確認コードの検証・再発行の申請を、時間あたりの回数で制限する（値は API の設計書で決める）。超えたら 429 を返す |
| ログインの記録 | セッションを作ったら [users](../db/tables/users.md).last_login_at を更新する。更新する前の値は [sessions](../db/tables/sessions.md).previous_login_at に残し、画面の「前回のログイン日時」に表示する |

### 多要素認証（MFA）

| ルール | 内容 |
| --- | --- |
| MFA が必要なユーザー | 設定 `MFA_REQUIRED=true`（既定）のときは全員。`false` のときは、本人が有効にしているユーザー（[users](../db/tables/users.md).is_mfa_enabled）だけ |
| 確認コード | 暗号論的に安全な乱数で作る 6 桁の数字。登録されたメールアドレスに送る |
| 確認コードの有効期限 | 送ってから 10 分。ただし、仮トークンの期限（パスワードの認証から 10 分）を超えない |
| 確認コードの使用 | 1 回だけ使える |
| 入力の失敗 | 5 回失敗したら、そのチャレンジを無効にし、ログインからやり直させる |
| 再送 | 前回の送信から 60 秒たってから、1 回のログインにつき 3 回まで。再送したら、前のコードは使えなくなる |
| 仮トークン | パスワードの認証が通ってから確認コードを入力するまでの状態を表す。セッションとは別のトークンで、パスワードの認証から 10 分有効。確認コードの検証に成功したら使えなくなる |
| 送り先の表示 | 多要素認証の画面では、送り先のメールアドレスの一部を伏せて表示する（例: `t***@example.com`） |

- メールの確認コードは、端末を持っていることを証明しない。このリスクは [ADR-019](../../plan/20261208_feat-apps-template/003-app-base-features.md#adr-019-mfa-はメールで送る-6-桁の確認コードとし既定で全員に必須にする) に記録している。
- 設定 `MFA_REQUIRED=false` にするプロジェクトは、先に base-sec を変更する（ASVS `6.3.3` を満たさなくなるため）。

### セッション

| ルール | 内容 |
| --- | --- |
| セッショントークン | 32 バイトの乱数。DB にはハッシュだけを保存する（[sessions](../db/tables/sessions.md)） |
| Cookie | `__Host-session`（`HttpOnly`・`Secure`・`SameSite=Lax`・`Path=/`）。仮トークンは `__Host-mfa`（同じ属性、10 分） |
| 操作がないときの期限 | 30 分（設定 `SESSION_IDLE_TIMEOUT_MINUTES`） |
| 最長の期限 | ログインから 12 時間（設定 `SESSION_ABSOLUTE_TIMEOUT_HOURS`）。操作していても延びない |
| ログインのときの再発行 | ログインのたびに新しいトークンを発行する（セッション固定攻撃の対策） |
| 失効 | 下の表のときに、セッションを無効にする |
| 期限切れ・失効のときの動作 | 認証が必要な API は 401 を返す。画面はログイン画面に移動させる |

| きっかけ | 無効にするセッション |
| --- | --- |
| ログアウト | そのセッション |
| パスワードの変更（[個人設定](personal-settings.md)） | そのユーザーの、変更した本人の今のセッション以外のすべて |
| パスワードの再設定 | そのユーザーのすべて |
| ユーザーの無効化・ロールの変更・メールアドレスの変更（[ユーザー管理](user-management.md)） | そのユーザーのすべて |

### パスワード

| ルール | 内容 |
| --- | --- |
| 長さ | 12〜128 文字。画面で 15 文字以上を推奨する案内を出す |
| 文字種 | 組み合わせを強制しない（ASVS `6.2.5`）。すべての Unicode の文字を使える |
| 受け付けないパスワード | よく使われるパスワードの一覧にあるもの、メールアドレス・ユーザー名を含むもの |
| 保存 | Argon2id でハッシュ化する（[users](../db/tables/users.md).password_hash） |
| 入力の補助 | 貼り付けを禁止しない。表示・非表示を切り替えられるようにする |

### パスワード再発行・初回パスワード設定

| ルール | 内容 |
| --- | --- |
| 申請の応答 | 登録の有無にかかわらず、同じ応答を返す。メールは、ユーザーがいて状態が `active` のときだけ送る |
| トークン | 32 バイトの乱数。DB にはハッシュだけを保存する（[auth_tokens](../db/tables/auth_tokens.md)） |
| 有効期限 | パスワード再発行は 30 分、招待は 72 時間 |
| トークンの使用 | 1 回だけ使える。同じユーザー・用途で新しいトークンを発行したら、前のトークンは使えなくなる |
| メールのリンク | `<APP_BASE_URL>/password/reset#token=...`（再発行）、`<APP_BASE_URL>/password/setup#token=...`（招待）。トークンは URL のフラグメントに入れ、画面が POST のボディで送る（[ADR-021](../../plan/20261208_feat-apps-template/003-app-base-features.md#adr-021-メールのリンクのトークンは-url-のフラグメントに入れる)）。リンクは設定 `APP_BASE_URL` から作り、リクエストの Host ヘッダーは使わない |
| 設定のあと | 自動ではログインさせない。再設定のときは、そのユーザーのすべてのセッションを無効にする。初回設定のときは、状態を `invited` から `active` にする |
| ロックの解除 | パスワードを再設定したら、ログインの失敗回数とロックを解除する |

### 監査ログ

この機能で記録する操作は次のとおり（記録する内容は [audit_logs](../db/tables/audit_logs.md)）。

| 操作 | action |
| --- | --- |
| ログイン（成功・失敗） | `login` |
| 確認コードの検証（成功・失敗） | `mfa_verification` |
| ログアウト | `logout` |
| パスワード再発行の申請 | `password_reset_request` |
| パスワード再設定（成功・失敗） | `password_reset` |
| 初回パスワード設定（成功・失敗） | `invitation_acceptance` |

## 状態遷移

この機能が変えるユーザーの状態（`invited` → `active`）の遷移は、[ユーザー管理](user-management.md#状態遷移)に書く。
セッション・トークン・確認コードは状態のカラムを持たず、有効期限と日時のカラム（`deleted_at`・`used_at`）で有効かどうかを判定する（各テーブルの設計書を参照）。

## 扱うデータ

| データ | 個人情報・機密情報 | 説明 |
| --- | --- | --- |
| メールアドレス | 個人情報 | ログインの ID、確認コード・リンクの送り先 |
| パスワード | 認証情報 | ハッシュだけを保存する。ログ・レスポンスに含めない |
| セッショントークン・仮トークン・招待と再発行のトークン | 認証情報 | ハッシュだけを保存する。ログ・レスポンスのボディ（web から backend へのレスポンスを除く）に含めない |
| 確認コード | 認証情報 | HMAC だけを保存する。ログ・レスポンスに含めない |
| IP アドレス・User-Agent | 個人情報 | セッションと監査ログに保存する。参照できるのは `admin` だけ（監査ログ） |

## 関連

- テーブル: [users](../db/tables/users.md)、[sessions](../db/tables/sessions.md)、[auth_tokens](../db/tables/auth_tokens.md)、[mfa_challenges](../db/tables/mfa_challenges.md)、[audit_logs](../db/tables/audit_logs.md)
- 機能: [ユーザー管理](user-management.md)（招待・状態遷移）、[個人設定](personal-settings.md)（パスワードの変更・MFA の有効化）、[ログ](logs.md)
- 画面: [ログイン](../screen/login.md)、[多要素認証](../screen/login-mfa.md)、[パスワード再発行の申請](../screen/password-forgot.md)、[パスワード再設定](../screen/password-reset.md)、[初回パスワード設定](../screen/password-setup.md)
- API: [`POST /sessions`](../api/auth/create-session.md)、[`DELETE /sessions/current`](../api/auth/delete-current-session.md)、[`POST /mfa-verifications`](../api/auth/create-mfa-verification.md)、[`POST /mfa-codes`](../api/auth/create-mfa-code.md)、[`POST /password-reset-requests`](../api/auth/create-password-reset-request.md)、[`POST /password-resets`](../api/auth/create-password-reset.md)、[`POST /invitation-acceptances`](../api/auth/create-invitation-acceptance.md)、[`GET /public-settings`](../api/settings/get-public-settings.md)
- バッチ: [期限切れの認証データの削除](../batch/cleanup-expired-auth-data.md)
