# 公開設定の取得

## 概要

画面の表示に必要な、公開してよい設定の値を返す API です。MFA が必須かどうか（セキュリティの画面での切り替えの表示）や、パスワードの長さ（入力欄の案内と補助の入力チェック）に使います。

## メソッド・パス

`GET /public-settings`

## 認可

| 項目 | 内容 |
| --- | --- |
| 認証 | 不要（ログイン前の画面（パスワード再設定・初回パスワード設定）でも使うため。返すのは公開してよい設定だけで、秘密の値・内部情報は含めない） |
| ロール | なし |
| リソース単位の制限 | なし |

## リクエスト

### パスパラメータ

なし

### クエリパラメータ

なし

### ボディ

なし

## レスポンス

ステータス: 200

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| mfaRequired | boolean | 設定 `MFA_REQUIRED` の値 |
| passwordMinLength | integer | パスワードの最小の長さ（12） |
| passwordMaxLength | integer | パスワードの最大の長さ（128） |

```json
{
  "mfaRequired": true,
  "passwordMinLength": 12,
  "passwordMaxLength": 128
}
```

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| なし | | |

## 処理概要

```mermaid
flowchart TD
    start([リクエストを受け取る]) --> read["設定（src/config.ts）とパスワードの方針の定数を読む"]
    read --> ok["200 mfaRequired・passwordMinLength・passwordMaxLength"]
```

1. 設定（`src/config.ts`）とパスワードの方針の定数から値を返す。

読み書きするテーブル: なし

- 項目を足すときは、公開してよい値か（秘密の値・内部の構成を明かさないか）を確かめる。

## 関連

- 機能: [認証](../../feature/authentication.md)、[個人設定](../../feature/personal-settings.md#mfa-の有効無効)
- 画面: [セキュリティ](../../screen/settings-security.md)、[パスワード再設定](../../screen/password-reset.md)、[初回パスワード設定](../../screen/password-setup.md)
