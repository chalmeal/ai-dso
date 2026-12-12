# CSV での登録の確認

## 概要

CSV でユーザーをまとめて登録する前に、登録する行を確かめる API です。何も登録しません。
[ユーザー管理](../../feature/user-management.md#csv-でユーザーをまとめて登録する)の CSV での登録で、確認の画面を表示するために使います。CSV の読み取り（文字コードの判別と解析）は web が行い、この API には行を JSON で送ります。

## メソッド・パス

`POST /user-import-validations`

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

### パスパラメータ

なし

### クエリパラメータ

なし

### ボディ

| 項目名 | 型 | 必須 | 入力チェック | 説明 |
| --- | --- | --- | --- | --- |
| rows | array\<object\> | ○ | 1〜100 件 | 登録する行 |
| rows[].line | integer | ○ | 2〜100000 | CSV の行番号（誤りの表示に使う） |
| rows[].name | string | ○ | 文字列（中身は下の「行の確認」で確かめる） | ユーザー名 |
| rows[].email | string | ○ | 文字列 | メールアドレス |
| rows[].role | string | ○ | 文字列 | ロール（`admin` / `normal`。CSV の「管理者」「一般」は web が変える） |

- 上の表にない項目は受け付けない（`VALIDATION_ERROR`）。
- ボディの形（件数・型・項目）が正しくないときは、行ごとの確認をせずに 400 を返す（`details` に `field: "rows"`）。

```json
{
  "rows": [
    { "line": 2, "name": "佐藤 花子", "email": "hanako@example.com", "role": "normal" },
    { "line": 3, "name": "鈴木 一郎", "email": "ichiro@example.com", "role": "admin" }
  ]
}
```

### 行の確認

| 項目 | 確かめること | reason |
| --- | --- | --- |
| name | 前後の空白を取り除いたあとで 1〜50 文字。制御文字は不可（[ユーザーの登録](create-user.md)と同じ） | `invalid` |
| email | メールアドレスの形式、254 文字以内（英小文字に正規化して確かめる） | `invalid` |
| email | ほかの行に同じメールアドレスがある（大文字・小文字を区別しない） | `duplicate_in_file` |
| email | 削除されていない別のユーザーで使われている | `already_used` |
| role | `admin` / `normal` | `invalid` |

## レスポンス

ステータス: 200（すべての行に誤りがない）

| 項目名 | 型 | 説明 |
| --- | --- | --- |
| count | integer | 登録できる件数 |

```json
{ "count": 2 }
```

## エラー

共通エラーは [errors.md](../errors.md) を参照。

| エラーコード | HTTP ステータス | 発生条件 |
| --- | --- | --- |
| VALIDATION_ERROR | 400 | 行に誤りがある。`details` に、誤りごとに `{ "line": 行番号, "field": "name" \| "email" \| "role", "reason": 上の表の reason }` を入れる |

## 処理概要

1. セッションとロール（`admin`）を確かめる。
2. ボディの形を確かめる。正しくなければ 400（`VALIDATION_ERROR`）を返す。
3. 行ごとに各項目を確かめ、ファイルの中のメールアドレスの重複を確かめる。
4. 形式の正しいメールアドレスについて、[users](../../db/tables/users.md) で使われているか（`deleted_at IS NULL`）を確かめる。
5. 誤りがあれば 400 で `details` を返す。なければ 200 で件数を返す。

読み書きするテーブル: [users](../../db/tables/users.md)（読み）

- 確認そのものは、監査ログに記録しない。

## 関連

- 機能: [ユーザー管理](../../feature/user-management.md#csv-での登録)
- 画面: [CSV で登録](../../screen/user-import.md)
- API: [CSV での登録](create-user-import.md)
