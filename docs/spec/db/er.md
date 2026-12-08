# ER 図

テーブル間の関連を表す ER 図です。テーブルを追加・変更したら、この図も更新してください。
各テーブルの詳細（カラム定義など）は、同じディレクトリの各テーブルの設計書を参照してください。

## 凡例

関連の記法は [Mermaid の erDiagram](https://mermaid.js.org/syntax/entityRelationshipDiagram.html) の記法（crow's foot notation）に従う。

| 記法 | 意味 |
| --- | --- |
| \|\|--\|\| | 1 対 1 |
| \|\|--o{ | 1 対 多（0 以上） |
| \|\|--\|{ | 1 対 多（1 以上） |
| }o--o{ | 多 対 多（0 以上） |

| 表記 | 意味 |
| --- | --- |
| PK | 主キー（Primary Key） |
| FK | 外部キー（Foreign Key） |
| UK | 一意キー（Unique Key） |

## ER 図

<!-- テーブルを追加したら、以下に関連を追記する -->

まだテーブルがありません。テーブルの設計書を追加したら、以下のように関連を追記してください。

```mermaid
erDiagram
    TABLE_A ||--o{ TABLE_B : "関連の説明"

    TABLE_A {
        int id PK
        string name
    }
    TABLE_B {
        int id PK
        int table_a_id FK
    }
```
