-- CreateTable
CREATE TABLE "users" (
    "id" BIGSERIAL NOT NULL,
    "user_id" VARCHAR(20) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "role" VARCHAR(20) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'invited',
    "password_hash" VARCHAR(255),
    "password_changed_at" TIMESTAMPTZ(3),
    "is_mfa_enabled" BOOLEAN NOT NULL DEFAULT false,
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(3),
    "last_login_at" TIMESTAMPTZ(3),
    "avatar_image" BYTEA,
    "avatar_content_type" VARCHAR(20),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(512),
    "previous_login_at" TIMESTAMPTZ(3),
    "last_accessed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_tokens" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "purpose" VARCHAR(20) NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "auth_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mfa_challenges" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "purpose" VARCHAR(20) NOT NULL,
    "challenge_token_hash" VARCHAR(64),
    "session_id" BIGINT,
    "code_hmac" VARCHAR(64) NOT NULL,
    "code_expires_at" TIMESTAMPTZ(3) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "failed_attempt_count" INTEGER NOT NULL DEFAULT 0,
    "resend_count" INTEGER NOT NULL DEFAULT 0,
    "last_sent_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "mfa_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "actor_user_id" BIGINT,
    "action" VARCHAR(50) NOT NULL,
    "target_type" VARCHAR(30),
    "target_id" VARCHAR(64),
    "result" VARCHAR(10) NOT NULL,
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(512),
    "detail" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uq_users_user_id" ON "users"("user_id");

-- CreateIndex
CREATE INDEX "idx_users_role_status" ON "users"("role", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sessions_token_hash" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "idx_sessions_user_id" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "idx_sessions_expires_at" ON "sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_auth_tokens_token_hash" ON "auth_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "idx_auth_tokens_user_id_purpose" ON "auth_tokens"("user_id", "purpose");

-- CreateIndex
CREATE INDEX "idx_auth_tokens_expires_at" ON "auth_tokens"("expires_at");

-- CreateIndex
CREATE INDEX "idx_mfa_challenges_user_id_purpose" ON "mfa_challenges"("user_id", "purpose");

-- CreateIndex
CREATE INDEX "idx_mfa_challenges_expires_at" ON "mfa_challenges"("expires_at");

-- CreateIndex
CREATE INDEX "idx_audit_logs_created_at" ON "audit_logs"("created_at");

-- CreateIndex
CREATE INDEX "idx_audit_logs_actor_user_id" ON "audit_logs"("actor_user_id");

-- CreateIndex
CREATE INDEX "idx_audit_logs_action" ON "audit_logs"("action");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "fk_sessions_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_tokens" ADD CONSTRAINT "fk_auth_tokens_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mfa_challenges" ADD CONSTRAINT "fk_mfa_challenges_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mfa_challenges" ADD CONSTRAINT "fk_mfa_challenges_session_id" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "fk_audit_logs_actor_user_id" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- ここから下は手で足した SQL（Prisma のスキーマでは書けないもの）。
-- 設計書: docs/spec/db/tables/
-- ---------------------------------------------------------------------------

-- 部分一意インデックス
CREATE UNIQUE INDEX "uq_users_email" ON "users"("email") WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX "uq_mfa_challenges_challenge_token_hash" ON "mfa_challenges"("challenge_token_hash") WHERE "challenge_token_hash" IS NOT NULL;

-- users のチェック制約
ALTER TABLE "users"
  ADD CONSTRAINT "ck_users_user_id" CHECK ("user_id" ~ '^[a-z0-9]{20}$'),
  ADD CONSTRAINT "ck_users_role" CHECK ("role" IN ('admin', 'normal')),
  ADD CONSTRAINT "ck_users_status" CHECK ("status" IN ('invited', 'active', 'disabled')),
  ADD CONSTRAINT "ck_users_email" CHECK ("email" = lower("email")),
  ADD CONSTRAINT "ck_users_failed_login_count" CHECK ("failed_login_count" >= 0),
  ADD CONSTRAINT "ck_users_avatar_content_type" CHECK ("avatar_content_type" IN ('image/png', 'image/jpeg', 'image/webp')),
  ADD CONSTRAINT "ck_users_avatar_pair" CHECK (("avatar_image" IS NULL) = ("avatar_content_type" IS NULL)),
  ADD CONSTRAINT "ck_users_avatar_size" CHECK (octet_length("avatar_image") <= 1048576),
  ADD CONSTRAINT "ck_users_active_password" CHECK ("status" <> 'active' OR "password_hash" IS NOT NULL);

-- sessions のチェック制約
ALTER TABLE "sessions"
  ADD CONSTRAINT "ck_sessions_expires_at" CHECK ("expires_at" > "created_at");

-- auth_tokens のチェック制約
ALTER TABLE "auth_tokens"
  ADD CONSTRAINT "ck_auth_tokens_purpose" CHECK ("purpose" IN ('invitation', 'password_reset')),
  ADD CONSTRAINT "ck_auth_tokens_expires_at" CHECK ("expires_at" > "created_at");

-- mfa_challenges のチェック制約
ALTER TABLE "mfa_challenges"
  ADD CONSTRAINT "ck_mfa_challenges_purpose" CHECK ("purpose" IN ('login', 'enable_mfa')),
  ADD CONSTRAINT "ck_mfa_challenges_purpose_ref" CHECK (
    ("purpose" = 'login' AND "challenge_token_hash" IS NOT NULL AND "session_id" IS NULL)
    OR ("purpose" = 'enable_mfa' AND "challenge_token_hash" IS NULL AND "session_id" IS NOT NULL)
  ),
  ADD CONSTRAINT "ck_mfa_challenges_failed_attempt_count" CHECK ("failed_attempt_count" BETWEEN 0 AND 5),
  ADD CONSTRAINT "ck_mfa_challenges_resend_count" CHECK ("resend_count" BETWEEN 0 AND 3),
  ADD CONSTRAINT "ck_mfa_challenges_code_expires_at" CHECK ("code_expires_at" <= "expires_at");

-- audit_logs のチェック制約
ALTER TABLE "audit_logs"
  ADD CONSTRAINT "ck_audit_logs_action" CHECK ("action" IN (
    'login', 'mfa_verification', 'logout', 'password_reset_request', 'password_reset',
    'invitation_acceptance', 'profile_update', 'avatar_update', 'avatar_deletion',
    'password_change', 'mfa_enable', 'mfa_disable', 'user_creation', 'user_update',
    'invitation_resend'
  )),
  ADD CONSTRAINT "ck_audit_logs_result" CHECK ("result" IN ('success', 'failure')),
  ADD CONSTRAINT "ck_audit_logs_target_pair" CHECK (("target_type" IS NULL) = ("target_id" IS NULL)),
  ADD CONSTRAINT "ck_audit_logs_target_type" CHECK ("target_type" IN ('user'));

-- 監査ログは追記だけにする。アプリ用の DB ユーザー（app）から UPDATE・DELETE の権限を外す。
-- app は開発環境の .devcontainer/db/init.sql で作る。本番でも同じ名前のユーザーを作る（ADR-017）。
REVOKE UPDATE, DELETE, TRUNCATE ON "audit_logs" FROM app;
