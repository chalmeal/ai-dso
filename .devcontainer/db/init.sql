-- ai-dso: 開発用 DB のユーザーと権限（DB の初回作成時に init.sh から実行する）
-- パスワードは psql の変数（:'migrator_password'・:'app_password'）で受け取り、このファイルには書かない。
-- 権限の設計: docs/spec/architecture/application.md、ADR-017

-- migrator: マイグレーション用。スキーマの作成・変更ができる。
-- CREATEDB は prisma migrate dev のシャドウ DB を作るため（開発環境だけ）。
CREATE ROLE migrator LOGIN CREATEDB PASSWORD :'migrator_password';

-- app: アプリ用。データの読み書きだけができる。
CREATE ROLE app LOGIN PASSWORD :'app_password';

REVOKE ALL ON DATABASE appdb FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE appdb TO migrator, app;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO migrator;
GRANT USAGE ON SCHEMA public TO app;

-- migrator が作るテーブル・シーケンスに、app の権限を自動で付ける
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app;
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO app;
