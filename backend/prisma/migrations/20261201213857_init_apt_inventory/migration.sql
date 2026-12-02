/*
  Warnings:

  - Added the required column `inventory_id` to the `apt_update` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "apt_update" ADD COLUMN     "inventory_id" UUID NOT NULL,
ADD COLUMN     "origin" VARCHAR(255);

-- AlterTable
ALTER TABLE "managed_server" ADD COLUMN     "reboot_required" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "apt_inventory" (
    "id" UUID NOT NULL,
    "server_id" UUID NOT NULL,
    "job_id" UUID,
    "collected_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "package_count" INTEGER NOT NULL DEFAULT 0,
    "security_count" INTEGER NOT NULL DEFAULT 0,
    "reboot_required" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "apt_inventory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "apt_inventory_server_id_collected_at_idx" ON "apt_inventory"("server_id", "collected_at");

-- CreateIndex
CREATE INDEX "apt_update_inventory_id_idx" ON "apt_update"("inventory_id");

-- AddForeignKey
ALTER TABLE "apt_inventory" ADD CONSTRAINT "apt_inventory_server_id_fkey" FOREIGN KEY ("server_id") REFERENCES "managed_server"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "apt_inventory" ADD CONSTRAINT "apt_inventory_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "job"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "apt_update" ADD CONSTRAINT "apt_update_inventory_id_fkey" FOREIGN KEY ("inventory_id") REFERENCES "apt_inventory"("id") ON DELETE CASCADE ON UPDATE CASCADE;
