-- AlterTable
ALTER TABLE "interactions" ADD COLUMN "bitrixPending" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "leads" ADD COLUMN "bitrixClaimedAt" TIMESTAMP(3),
ADD COLUMN "bitrixId" INTEGER,
ADD COLUMN "bitrixPending" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "leads_bitrixPending_idx" ON "leads"("bitrixPending");
