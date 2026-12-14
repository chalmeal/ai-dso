# ER 図

テーブル間の関連を表す ER 図です。テーブルを追加・変更したら、この図も更新してください。
各テーブルの詳細（カラム定義など）は、[tables/](tables/README.md) の各テーブルの設計書を参照してください。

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

- 共通カラム（`created_at`・`updated_at`・`deleted_at`）は図から省いている。
- `event_logs` は、ほかのテーブルと関連を持たない。

```mermaid
erDiagram
    users ||--o{ sessions : "ログインする"
    users ||--o{ auth_tokens : "招待・再発行のトークンを持つ"
    users ||--o{ mfa_challenges : "確認コードを受け取る"
    sessions ||--o{ mfa_challenges : "MFA を有効にする"
    users |o--o{ audit_logs : "操作する"

    users {
        bigint id PK
        varchar user_id UK
        varchar email UK
        varchar name
        varchar role
        varchar status
        varchar password_hash
        timestamptz password_changed_at
        boolean is_mfa_enabled
        integer failed_login_count
        timestamptz locked_until
        timestamptz last_login_at
        bytea avatar_image
        varchar avatar_content_type
    }
    sessions {
        bigint id PK
        bigint user_id FK
        varchar token_hash UK
        varchar ip_address
        varchar user_agent
        timestamptz previous_login_at
        timestamptz last_accessed_at
        timestamptz expires_at
    }
    auth_tokens {
        bigint id PK
        bigint user_id FK
        varchar purpose
        varchar token_hash UK
        timestamptz expires_at
        timestamptz used_at
    }
    mfa_challenges {
        bigint id PK
        bigint user_id FK
        varchar purpose
        varchar challenge_token_hash UK
        bigint session_id FK
        varchar code_hmac
        timestamptz code_expires_at
        timestamptz expires_at
        integer failed_attempt_count
        integer resend_count
        timestamptz last_sent_at
        timestamptz used_at
    }
    audit_logs {
        bigint id PK
        bigint actor_user_id FK
        varchar action
        varchar target_type
        varchar target_id
        varchar result
        varchar ip_address
        varchar user_agent
        jsonb detail
    }
    event_logs {
        bigint id PK
        varchar event_type
        varchar name
        varchar status
        varchar message
        jsonb detail
        timestamptz started_at
        timestamptz finished_at
    }
```
