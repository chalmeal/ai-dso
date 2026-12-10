# ユーザー管理

## 概要

管理者（`admin`）が、システムを使うユーザーを管理するための機能です。次の機能を含みます。

- ユーザーの一覧（検索・絞り込み・ページング）
- ユーザーの登録と招待メールの送信
- ユーザーの編集（ユーザー名・メールアドレス・ロール・状態）
- 招待の再送

ユーザーは管理者が登録し、招待メールのリンクから本人が初回のパスワードを設定します（[ADR-020](../../plan/20261208_feat-apps-template/003-app-base-features.md#adr-020-ユーザーは管理者が登録し招待メールのリンクから本人が初回のパスワードを設定する)）。利用者が自分で登録する機能はありません。
ユーザーを削除する機能はなく、無効にすることで代えます。

## 対応する要件

[要件定義書: アプリケーションの基本機能](../../requirement/app-base-features.md) の FR-USER-01〜07、NFR-SEC-05

## 利用者・ロール

| 操作 | admin | normal | 備考 |
| --- | --- | --- | --- |
| ユーザーの一覧・詳細を見る | ○ | － | |
| ユーザーを登録する（招待） | ○ | － | |
| ユーザー名・メールアドレスを変える | ○ | － | 自分自身も変えられる |
| ロールを変える | △ | － | 自分自身のロールは変えられない |
| ユーザーを無効・有効にする | △ | － | 自分自身は無効にできない |
| 招待を再送する | △ | － | 状態が `invited` のユーザーだけ |

- 最初の管理者は、画面ではなく CLI（`user:invite-admin`）で招待する。画面から最初の管理者を作る仕組みは作らない（誰でも管理者になれる入り口を作らないため）。

## ユースケース

### ユーザーを登録する（招待）

```mermaid
sequenceDiagram
    actor admin as 管理者
    participant screen as 画面（web）
    participant api as API（backend）
    participant mail as メール
    actor user as 招待されたユーザー
    admin->>screen: ユーザー名・メールアドレス・ロールを入力する
    screen->>api: POST /users
    alt メールアドレスがすでに使われている
        api-->>screen: 409
        screen-->>admin: エラーを表示する
    else 登録できる
        api->>mail: 招待のリンクを送る（72 時間有効）
        api-->>screen: 201（状態は invited）
        screen-->>admin: 完了を表示し、ユーザーの一覧に戻る
    end
    mail-->>user: 招待メール
    Note over user: リンクから初回パスワードを設定する（認証の機能）
```

- 招待メールの送信に失敗しても、ユーザーの登録は取り消さない。画面に送信に失敗したことを表示し、編集画面から招待を再送できるようにする。

### ユーザーを編集する

```mermaid
sequenceDiagram
    actor admin as 管理者
    participant screen as 画面（web）
    participant api as API（backend）
    participant mail as メール
    admin->>screen: ユーザー名・メールアドレス・ロール・状態を変える
    screen->>api: PATCH /users/{userId}
    alt 自分自身のロールを変えた・自分自身を無効にした
        api-->>screen: 409
        screen-->>admin: エラーを表示する
    else メールアドレスがすでに使われている
        api-->>screen: 409
        screen-->>admin: エラーを表示する
    else 定義していない状態の遷移
        api-->>screen: 409
        screen-->>admin: エラーを表示する
    else 更新できる
        opt メールアドレスを変えた
            api->>mail: 変更前のメールアドレスに、変わったことを知らせる
        end
        api-->>screen: 200
        screen-->>admin: 完了を表示する
    end
```

- 無効にするときは、確認のダイアログを表示する。

### 招待を再送する

```mermaid
sequenceDiagram
    actor admin as 管理者
    participant screen as 画面（web）
    participant api as API（backend）
    participant mail as メール
    admin->>screen: 編集画面で「招待を再送」を押す
    screen->>api: POST /users/{userId}/invitations
    alt 状態が invited でない
        api-->>screen: 409
        screen-->>admin: エラーを表示する
    else 再送できる
        api->>mail: 新しい招待のリンクを送る（前のリンクは使えなくなる）
        api-->>screen: 201
        screen-->>admin: 完了を表示する
    end
```

## 業務ルール

### 一覧

| ルール | 内容 |
| --- | --- |
| 表示する項目 | ユーザー ID（[users](../db/tables/users.md).user_id）・ユーザー名・メールアドレス・ロール・状態・前回のログイン日時・登録日時 |
| 検索 | ユーザー名・メールアドレスの部分一致（1 つの検索欄で両方を対象にする） |
| 絞り込み | ロール・状態 |
| 並び順 | 登録日時の新しい順（既定）。ユーザー名・前回のログイン日時でも並び替えられる |
| ページング | 既定 20 件、上限 100 件（[api の記載ルール](../api/conventions.md)） |
| 削除済みのユーザー | 表示しない（`deleted_at IS NULL` の行だけ） |

### 登録・編集の入力

| 項目 | 登録 | 編集 | 入力チェック |
| --- | --- | --- | --- |
| ユーザー名 | 必須 | 変更できる | 1〜50 文字、前後の空白を取り除く、制御文字を受け付けない |
| メールアドレス | 必須 | 変更できる | メールアドレスの形式、254 文字以内、英小文字に正規化する、削除されていないユーザーの中で重複しない |
| ロール | 必須 | 変更できる（自分自身を除く） | `admin` / `normal` |
| 状態 | － （`invited` で登録する） | 変更できる（下の状態遷移の範囲で。自分自身は無効にできない） | `active` / `disabled` |

- パスワード・MFA の設定・ロックの状態は、管理者が直接変えられない。パスワードを忘れたユーザーは、本人がパスワード再発行を行う。

### 変更したときの影響

| 変更 | 影響 |
| --- | --- |
| ロールの変更 | そのユーザーのすべてのセッションを無効にする（新しいロールで再ログインさせる） |
| 無効化 | そのユーザーのすべてのセッションと、使っていない招待・再発行のトークンを無効にする |
| メールアドレスの変更 | そのユーザーのすべてのセッションと、使っていない招待・再発行のトークンを無効にする。変更前のメールアドレスに、変わったことを知らせるメールを送る（乗っ取りに気付けるようにするため）。招待中のユーザーなら、新しいメールアドレスに招待を送り直す |

### 招待

| ルール | 内容 |
| --- | --- |
| 招待のリンク | 72 時間有効、1 回だけ使える（[認証](authentication.md#パスワード再発行初回パスワード設定)） |
| 再送 | 状態が `invited` のユーザーだけ。再送したら、前のリンクは使えなくなる |
| 期限切れ | 期限が切れても状態は `invited` のまま。管理者が再送する |

### 管理者が 0 人にならないようにする

- `admin` は、自分自身のロールを変えたり、自分自身を無効にしたりできない。
- これにより、ログインしている管理者が少なくとも 1 人残る。

### 監査ログ

この機能で記録する操作は次のとおり（記録する内容は [audit_logs](../db/tables/audit_logs.md)）。

| 操作 | action |
| --- | --- |
| ユーザーの登録と招待 | `user_creation` |
| ユーザーの更新 | `user_update` |
| 招待の再送 | `invitation_resend` |

## 状態遷移

ユーザーの状態（[users](../db/tables/users.md).status）の遷移です。ユーザーの状態はこの設計書を正とします。

```mermaid
stateDiagram-v2
    [*] --> invited: 管理者が登録する
    invited --> active: 招待のリンクから初回パスワードを設定する
    invited --> disabled: 管理者が無効にする
    active --> disabled: 管理者が無効にする
    disabled --> active: 管理者が有効にする
    disabled --> invited: 管理者が有効にする（パスワード未設定のとき）
    state "招待中（invited）" as invited
    state "有効（active）" as active
    state "無効（disabled）" as disabled
```

| 遷移元 | 遷移先 | 操作 | 実行できるロール | 条件 |
| --- | --- | --- | --- | --- |
| （なし） | invited | ユーザーを登録する | admin | メールアドレスが、削除されていないユーザーの中で重複しない。ユーザー ID（`user_id`）はこのときに作る |
| invited | active | 初回パスワードを設定する（[認証](authentication.md#初回パスワード設定)） | 招待されたユーザー本人（ログインしていない状態） | 招待のトークンが使える |
| invited | disabled | 無効にする | admin | 自分自身ではない |
| active | disabled | 無効にする | admin | 自分自身ではない |
| disabled | active | 有効にする | admin | パスワードを設定済み（`password_hash` が NULL でない） |
| disabled | invited | 有効にする | admin | パスワードを設定していない（招待中のまま無効にしたユーザー）。新しい招待メールを送る |

- 定義していない遷移（例: `active` → `invited`）は受け付けず、API は 409（`CONFLICT`）を返す。
- 画面の状態の選択肢は「有効」「無効」の 2 つとし、「有効」を選んだときにパスワードの有無で `active` か `invited` かを決める。

## 扱うデータ

| データ | 個人情報・機密情報 | 説明 |
| --- | --- | --- |
| ユーザー名・メールアドレス | 個人情報 | 管理者だけが一覧・詳細で見られる |
| ロール・状態・前回のログイン日時 | なし | |
| 招待のトークン | 認証情報 | ハッシュだけを保存する（[auth_tokens](../db/tables/auth_tokens.md)） |

## 関連

- テーブル: [users](../db/tables/users.md)、[auth_tokens](../db/tables/auth_tokens.md)、[sessions](../db/tables/sessions.md)、[audit_logs](../db/tables/audit_logs.md)
- 機能: [認証](authentication.md)（初回パスワード設定・セッションの失効）、[ログ](logs.md)
- 画面: [ユーザーの一覧](../screen/user-list.md)、[登録](../screen/user-create.md)、[編集](../screen/user-edit.md)
- API: [`GET /users`](../api/users/list-users.md)、[`POST /users`](../api/users/create-user.md)、[`GET /users/{userId}`](../api/users/get-user.md)、[`PATCH /users/{userId}`](../api/users/update-user.md)、[`POST /users/{userId}/invitations`](../api/users/create-user-invitation.md)
