# 画面遷移図

画面の間の遷移を示します。画面を追加・変更・削除したら、この図も更新してください。
ログイン後の画面は、どの画面からもトップバー・サイドバーと、個人設定・管理者設定の画面の中のメニュー（[共通レイアウト](layout.md)）で移動できます。図では、これらからの遷移を「メニュー」とまとめて書きます。

## ログイン前

```mermaid
flowchart LR
    login[ログイン] -->|MFA が必要| mfa[多要素認証]
    login -->|MFA が不要でログイン成功| dashboard[ダッシュボード]
    mfa -->|確認コードが正しい| dashboard
    mfa -->|仮トークンが無効・やり直す| login
    login -->|パスワードを忘れた方| forgot[パスワード再発行の申請]
    forgot -->|ログイン画面に戻る| login
    resetMail[/再発行のメールのリンク/] --> reset[パスワード再設定]
    reset -->|設定が済んだ| login
    reset -->|トークンが無効・もう一度申請する| forgot
    inviteMail[/招待メールのリンク/] --> setup[初回パスワード設定]
    setup -->|設定が済んだ| login
```

## ログイン後

```mermaid
flowchart LR
    dashboard[ダッシュボード] -->|メニュー| profile[個人設定 > 基本情報]
    dashboard -->|メニュー| security[個人設定 > セキュリティ]
    dashboard -->|メニュー| releaseList[個人設定 > リリース情報の一覧]
    dashboard -->|最新のリリース情報を押す| releaseDetail[個人設定 > リリース情報の詳細]
    releaseList -->|リリースを押す| releaseDetail
    releaseDetail -->|一覧に戻る| releaseList
    dashboard -->|メニュー（admin だけ）| userList[管理者設定 > ユーザーの一覧]
    dashboard -->|メニュー（admin だけ）| auditLog[管理者設定 > 監査ログ]
    dashboard -->|メニュー（admin だけ）| eventLog[管理者設定 > イベントログ]
    userList -->|登録ボタンを押す| userCreate[管理者設定 > ユーザーの登録]
    userList -->|ユーザーを押す| userEdit[管理者設定 > ユーザーの編集]
    userCreate -->|登録が済んだ・キャンセル| userList
    userEdit -->|保存が済んだ・一覧に戻る| userList
    anyPage[ログイン後のすべての画面] -->|アプリ名を押す| dashboard
    anyPage -->|アイコンのメニューの「ログアウト」| login
    anyPage -->|セッションの期限切れ| login
```

- ログインしていない状態でログイン後の画面を開くと、ログイン画面に移動する。
- ログインしている状態でログイン前の画面（ログイン・多要素認証・パスワード再発行の申請）を開くと、ダッシュボードに移動する。パスワード再設定・初回パスワード設定は、ログイン中でも表示する（メールのリンクから開くため）。
- `normal` のユーザーが管理者設定の画面の URL を開くと、404 の画面を表示する（画面があることを明かさない）。
- `/` は、ログイン中ならダッシュボードに、ログインしていなければログインに移動する。

## 関連

- [共通レイアウト](layout.md)
- [ロール定義](../feature/roles.md)
