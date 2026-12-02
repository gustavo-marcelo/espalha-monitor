-- CreateEnum
CREATE TYPE "JobType" AS ENUM ('CONNECTION_TEST', 'METRICS_SNAPSHOT', 'DISK_SNAPSHOT', 'APT_REFRESH', 'APT_UPGRADE', 'REBOOT');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "job" (
    "id" UUID NOT NULL,
    "server_id" UUID NOT NULL,
    "type" "JobType" NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
    "payload" JSONB NOT NULL DEFAULT '{}',
    "error" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),

    CONSTRAINT "job_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_execution" (
    "id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(6),
    "exitCode" INTEGER,
    "stdout" TEXT,
    "stderr" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_execution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "metric_snapshot" (
    "id" UUID NOT NULL,
    "server_id" UUID NOT NULL,
    "cpu_load_1" DOUBLE PRECISION,
    "cpu_load_5" DOUBLE PRECISION,
    "cpu_load_15" DOUBLE PRECISION,
    "memory_total" BIGINT,
    "memory_free" BIGINT,
    "memory_available" BIGINT,
    "disk_total" BIGINT,
    "disk_free" BIGINT,
    "uptime_seconds" DOUBLE PRECISION,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "metric_snapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "disk_snapshot" (
    "id" UUID NOT NULL,
    "server_id" UUID NOT NULL,
    "filesystem" VARCHAR(255) NOT NULL,
    "size" BIGINT,
    "used" BIGINT,
    "available" BIGINT,
    "use_percent" DOUBLE PRECISION,
    "mountpoint" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "disk_snapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "apt_update" (
    "id" UUID NOT NULL,
    "server_id" UUID NOT NULL,
    "package_name" VARCHAR(255) NOT NULL,
    "current_version" VARCHAR(100),
    "candidate_version" VARCHAR(100),
    "is_security" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "apt_update_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "job_server_id_status_created_at_idx" ON "job"("server_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "job_status_created_at_idx" ON "job"("status", "created_at");

-- CreateIndex
CREATE INDEX "job_execution_job_id_idx" ON "job_execution"("job_id");

-- CreateIndex
CREATE INDEX "metric_snapshot_server_id_created_at_idx" ON "metric_snapshot"("server_id", "created_at");

-- CreateIndex
CREATE INDEX "disk_snapshot_server_id_created_at_idx" ON "disk_snapshot"("server_id", "created_at");

-- CreateIndex
CREATE INDEX "apt_update_server_id_created_at_idx" ON "apt_update"("server_id", "created_at");

-- CreateIndex
CREATE INDEX "apt_update_is_security_idx" ON "apt_update"("is_security");

-- AddForeignKey
ALTER TABLE "job" ADD CONSTRAINT "job_server_id_fkey" FOREIGN KEY ("server_id") REFERENCES "managed_server"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_execution" ADD CONSTRAINT "job_execution_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "metric_snapshot" ADD CONSTRAINT "metric_snapshot_server_id_fkey" FOREIGN KEY ("server_id") REFERENCES "managed_server"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disk_snapshot" ADD CONSTRAINT "disk_snapshot_server_id_fkey" FOREIGN KEY ("server_id") REFERENCES "managed_server"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "apt_update" ADD CONSTRAINT "apt_update_server_id_fkey" FOREIGN KEY ("server_id") REFERENCES "managed_server"("id") ON DELETE CASCADE ON UPDATE CASCADE;
