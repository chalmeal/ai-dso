-- CreateTable
CREATE TABLE "event_logs" (
    "id" BIGSERIAL NOT NULL,
    "event_type" VARCHAR(20) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'started',
    "message" VARCHAR(1000),
    "detail" JSONB,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "event_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_event_logs_started_at" ON "event_logs"("started_at");

-- CreateIndex
CREATE INDEX "idx_event_logs_event_type_status" ON "event_logs"("event_type", "status");

-- ---------------------------------------------------------------------------
-- ここから下は手で足した SQL（Prisma のスキーマでは書けないもの）。
-- 設計書: docs/spec/db/tables/event_logs.md
-- ---------------------------------------------------------------------------

ALTER TABLE "event_logs"
  ADD CONSTRAINT "ck_event_logs_event_type" CHECK ("event_type" IN ('batch', 'webhook', 'system')),
  ADD CONSTRAINT "ck_event_logs_status" CHECK ("status" IN ('started', 'succeeded', 'failed')),
  ADD CONSTRAINT "ck_event_logs_finished_at_status" CHECK (
    ("status" = 'started' AND "finished_at" IS NULL)
    OR ("status" <> 'started' AND "finished_at" IS NOT NULL)
  ),
  ADD CONSTRAINT "ck_event_logs_finished_at" CHECK ("finished_at" IS NULL OR "finished_at" >= "started_at");
