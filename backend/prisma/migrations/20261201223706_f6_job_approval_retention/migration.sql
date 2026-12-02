-- AlterTable
ALTER TABLE "job" ADD COLUMN     "approved_at" TIMESTAMPTZ(6),
ADD COLUMN     "approved_by_id" UUID,
ADD COLUMN     "requires_approval" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "job_execution" ADD COLUMN     "attempt" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX "job_requires_approval_approved_at_idx" ON "job"("requires_approval", "approved_at");

-- AddForeignKey
ALTER TABLE "job" ADD CONSTRAINT "job_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
