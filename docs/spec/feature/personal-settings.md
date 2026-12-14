# 個人設定

## 概要

ログインしている利用者が、自分の情報を確かめ、変えるための機能です。すべてのロールが使えます。次の機能を含みます。

- 基本情報: ユーザー ID・ユーザー名・メールアドレス・権限・アイコンの表示、ユーザー名とアイコンの変更
- セキュリティ: パスワードの変更、MFA の有効・無効の切り替え（設定 `MFA_REQUIRED=false` のときだけ）
- リリース情報: リリースの一覧と詳細の表示

画面は、ログイン後の共通レイアウト（トップバー・サイドバー）の中に表示します。トップバーのアイコンのメニューと、サイドバーの「個人設定」から開きます。

## 対応する要件

[要件定義書: アプリケーションの基本機能](../../requirement/app-base-features.md) の FR-SETTINGS-01〜06（ダッシュボードと共通レイアウトの要件 FR-DASH・FR-LAYOUT は、機能ではなく画面の要件のため、画面の設計書で扱う）

## 利用者・ロール

| 操作 | admin | normal | 備考 |
| --- | --- | --- | --- |
| 基本情報を見る | △ | △ | 本人のデータのみ |
| ユーザー名を変える | △ | △ | 本人のデータのみ |
| アイコンを設定・削除する | △ | △ | 本人のデータのみ |
| 他のユーザーのアイコンを見る | ○ | ○ | 画面の表示に使う |
| パスワードを変える | △ | △ | 本人のデータのみ |
| MFA を有効・無効にする | △ | △ | 本人のデータのみ。設定 `MFA_REQUIRED=false` のときだけ |
| リリース情報を見る | ○ | ○ | |

- 本人のデータの操作は、セッションのユーザーだけを対象にする。API はユーザー ID を受け取らない（他人のデータを ID の指定で操作できないようにするため）。
- メールアドレスと権限は、本人は変えられない。変えるのは `admin` が [ユーザー管理](user-management.md) で行う。

## ユースケース

### アイコンを設定する

```mermaid
sequenceDiagram
    actor user as 利用者
    participant screen as 画面（web）
    participant api as API（backend）
    user->>screen: 画像ファイルを選ぶ
    screen->>screen: 形式・サイズを確かめる（補助）
    screen->>api: PUT /me/avatar
    alt 形式が PNG・JPEG・WebP でない、または 1MB を超える
        api-->>screen: 400
        screen-->>user: エラーを表示する
    else 受け付けられる
        api-->>screen: 200
        screen-->>user: 新しいアイコンを表示する
    end
```

### パスワードを変える

```mermaid
sequenceDiagram
    actor user as 利用者
    participant screen as 画面（web）
    participant api as API（backend）
    user->>screen: 現在のパスワードと新しいパスワード（確認用を含む）を入力する
    screen->>api: PUT /me/password
    alt 現在のパスワードが違う
        api-->>screen: 400
        screen-->>user: エラーを表示する
    else 新しいパスワードが方針に合わない
        api-->>screen: 400
        screen-->>user: 理由を表示する
    else 変更できる
        api-->>screen: 200（今のセッション以外を無効にする）
        screen-->>user: 完了を表示する
    end
```

### MFA を有効にする（設定 `MFA_REQUIRED=false` のとき）

```mermaid
sequenceDiagram
    actor user as 利用者
    participant screen as 画面（web）
    participant api as API（backend）
    participant mail as メール
    user->>screen: 多要素認証のトグルをオンにする
    screen->>api: POST /me/mfa-codes
    api->>mail: 6 桁の確認コードを送る
    api-->>screen: 200
    screen-->>user: 確認コードの入力欄を表示する
    user->>screen: 確認コードを入力する
    screen->>api: PUT /me/mfa（有効、確認コード）
    alt コードが正しい
        api-->>screen: 200
        screen-->>user: 有効になったことを表示する
    else コードが違う・期限切れ
        api-->>screen: 400
        screen-->>user: エラーを表示する
    end
```

- 有効にするときに確認コードを求めるのは、登録されたメールアドレスでコードを受け取れることを確かめるため（受け取れないまま有効にすると、ログインできなくなる）。

### MFA を無効にする（設定 `MFA_REQUIRED=false` のとき）

```mermaid
sequenceDiagram
    actor user as 利用者
    participant screen as 画面（web）
    participant api as API（backend）
    user->>screen: 「無効にする」を押し、パスワードを入力する
    screen->>api: PUT /me/mfa（無効、パスワード）
    alt パスワードが違う
        api-->>screen: 400
        screen-->>user: エラーを表示する
    else 無効にできる
        api-->>screen: 200
        screen-->>user: 無効になったことを表示する
    end
```

## 業務ルール

### 基本情報

| 項目 | 表示 | 本人による変更 | 入力チェック |
| --- | --- | --- | --- |
| ユーザー ID | ○ | － | （[users](../db/tables/users.md).user_id。英小文字と数字の 20 文字。登録のときに決まり、変わらない） |
| ユーザー名 | ○ | ○ | 必須、1〜50 文字、前後の空白を取り除く、制御文字を受け付けない |
| メールアドレス | ○ | － | （変更は管理者が行う） |
| 権限 | ○（ロールの日本語名） | － | |
| アイコン | ○ | ○（設定・削除） | 下の「アイコン」 |

### アイコン

| ルール | 内容 |
| --- | --- |
| 形式 | PNG・JPEG・WebP。ファイルの先頭のバイト（マジックナンバー）で判定する。拡張子と Content-Type は信用しない。SVG は受け付けない（スクリプトを含みうるため） |
| サイズ | 1MB まで |
| 未設定のとき | ユーザー名の頭文字を表示する |
| 取得 | ログイン中のユーザーなら、誰のアイコンでも取得できる。返すときは判定した形式の Content-Type と `X-Content-Type-Options: nosniff` を付ける |
| メタデータ | 画像のメタデータ（撮影場所の位置情報など）は消さない。アップロードの画面で、その旨を案内する |
| 保存 | [users](../db/tables/users.md).avatar_image・avatar_content_type（[ADR-023](../../plan/20261208_feat-apps-template/003-app-base-features.md#adr-023-アイコンの画像は-users-テーブルに保存する)） |

### パスワードの変更

| ルール | 内容 |
| --- | --- |
| 本人の確認 | 現在のパスワードの入力を求める |
| 新しいパスワード | [認証](authentication.md#パスワード)のパスワードの方針に従う。現在のパスワードと同じものは受け付けない |
| 変更のあと | 今のセッション以外の、そのユーザーのすべてのセッションを無効にする |
| 回数制限 | 現在のパスワードの誤りが続いたら、ログインと同じく回数を制限する（値は API の設計書で決める） |

### MFA の有効・無効

| ルール | 内容 |
| --- | --- |
| 切り替えられるとき | 設定 `MFA_REQUIRED=false` のときだけ。`true` のときは、画面の切り替えを有効の状態で非活性にし、API も 409（`CONFLICT`）を返す |
| 有効にするとき | 登録されたメールアドレスに確認コードを送り、その入力を求める。確認コードのルール（有効期限 10 分、1 回限り、5 回の失敗で無効、再送の制限）は [認証](authentication.md#多要素認証mfa) と同じ |
| 無効にするとき | パスワードの再入力を求める |

### リリース情報

| ルール | 内容 |
| --- | --- |
| 置き場所 | リポジトリの `apps/web/content/releases/` に、1 リリース 1 ファイルの Markdown で書く。先頭の YAML にバージョン・日付・タイトルを書く |
| 一覧 | バージョン・日付・タイトルを、日付の新しい順に表示する |
| 詳細 | Markdown の本文を表示する。HTML は無効にし、リンクは `http`・`https` だけを許す |
| 変更 | 画面からは変えられない。Markdown を編集してデプロイする |
| 識別子 | 詳細の URL の `{slug}` は、ファイル名（拡張子を除く）。英小文字・数字・ハイフン・ドットだけを許す |

### 監査ログ

この機能で記録する操作は次のとおり（記録する内容は [audit_logs](../db/tables/audit_logs.md)）。

| 操作 | action |
| --- | --- |
| ユーザー名の変更 | `profile_update` |
| アイコンの設定・削除 | `avatar_update`・`avatar_deletion` |
| パスワードの変更（成功・失敗） | `password_change` |
| MFA の有効化・無効化（成功・失敗） | `mfa_enable`・`mfa_disable` |

## 状態遷移

なし

## 扱うデータ

| データ | 個人情報・機密情報 | 説明 |
| --- | --- | --- |
| ユーザー名・メールアドレス | 個人情報 | 本人の基本情報 |
| アイコンの画像 | 個人情報（顔写真の可能性） | ログイン中のユーザーなら誰でも見られる |
| パスワード | 認証情報 | 変更のときに入力する。ハッシュだけを保存する |
| 確認コード | 認証情報 | MFA を有効にするときに使う |
| リリース情報 | なし | 公開してよい内容だけを書く |

## 関連

- テーブル: [users](../db/tables/users.md)、[sessions](../db/tables/sessions.md)、[mfa_challenges](../db/tables/mfa_challenges.md)、[audit_logs](../db/tables/audit_logs.md)
- 機能: [認証](authentication.md)（パスワードの方針・セッション・確認コード）、[ユーザー管理](user-management.md)（メールアドレス・権限の変更）
- 画面: [基本情報](../screen/settings-profile.md)、[セキュリティ](../screen/settings-security.md)、[リリース情報の一覧](../screen/release-list.md)、[リリース情報の詳細](../screen/release-detail.md)、[ログイン後の共通レイアウト](../screen/layout.md)
- API: [`GET /me`](../api/me/get-me.md)、[`PATCH /me`](../api/me/update-me.md)、[`PUT /me/avatar`](../api/me/update-my-avatar.md)、[`DELETE /me/avatar`](../api/me/delete-my-avatar.md)、[`GET /users/{userId}/avatar`](../api/users/get-user-avatar.md)、[`PUT /me/password`](../api/me/update-my-password.md)、[`POST /me/mfa-codes`](../api/me/create-my-mfa-code.md)、[`PUT /me/mfa`](../api/me/update-my-mfa.md)
