-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'OPERATOR', 'VIEWER');

-- CreateEnum
CREATE TYPE "ServerStatus" AS ENUM ('UNKNOWN', 'ONLINE', 'OFFLINE', 'DEGRADED', 'MAINTENANCE');

-- CreateTable
CREATE TABLE "app_user" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'VIEWER',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "app_user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "server_group" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "server_group_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ssh_identity" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "remote_username" VARCHAR(100) NOT NULL,
    "private_key_ref" VARCHAR(500) NOT NULL,
    "public_key_fingerprint" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ssh_identity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "managed_server" (
    "id" UUID NOT NULL,
    "group_id" UUID,
    "identity_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "hostname" VARCHAR(255),
    "address" VARCHAR(255) NOT NULL,
    "ssh_port" INTEGER NOT NULL DEFAULT 22,
    "ssh_username" VARCHAR(100) NOT NULL,
    "distribution" VARCHAR(100),
    "distribution_version" VARCHAR(50),
    "kernel_version" VARCHAR(100),
    "status" "ServerStatus" NOT NULL DEFAULT 'UNKNOWN',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "last_seen_at" TIMESTAMPTZ(6),
    "last_check_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "managed_server_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_event" (
    "id" UUID NOT NULL,
    "actor_id" UUID,
    "server_id" UUID,
    "action" VARCHAR(80) NOT NULL,
    "details" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "app_user_email_key" ON "app_user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "server_group_name_key" ON "server_group"("name");

-- CreateIndex
CREATE UNIQUE INDEX "ssh_identity_name_key" ON "ssh_identity"("name");

-- CreateIndex
CREATE UNIQUE INDEX "managed_server_name_key" ON "managed_server"("name");

-- CreateIndex
CREATE INDEX "managed_server_group_id_idx" ON "managed_server"("group_id");

-- CreateIndex
CREATE INDEX "managed_server_status_idx" ON "managed_server"("status");

-- CreateIndex
CREATE UNIQUE INDEX "managed_server_address_ssh_port_key" ON "managed_server"("address", "ssh_port");

-- CreateIndex
CREATE INDEX "audit_event_created_at_idx" ON "audit_event"("created_at");

-- CreateIndex
CREATE INDEX "audit_event_server_id_created_at_idx" ON "audit_event"("server_id", "created_at");

-- AddForeignKey
ALTER TABLE "managed_server" ADD CONSTRAINT "managed_server_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "server_group"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "managed_server" ADD CONSTRAINT "managed_server_identity_id_fkey" FOREIGN KEY ("identity_id") REFERENCES "ssh_identity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_server_id_fkey" FOREIGN KEY ("server_id") REFERENCES "managed_server"("id") ON DELETE SET NULL ON UPDATE CASCADE;
