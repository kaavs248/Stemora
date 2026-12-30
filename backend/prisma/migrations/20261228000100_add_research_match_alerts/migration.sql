CREATE TABLE "ResearchMatchAlert" (
  "id" TEXT NOT NULL,
  "researcherId" TEXT NOT NULL,
  "sampleType" "SampleType",
  "status" "SampleStatus",
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ResearchMatchAlert_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ResearchMatchAlert_researcherId_idx" ON "ResearchMatchAlert"("researcherId");
ALTER TABLE "ResearchMatchAlert" ADD CONSTRAINT "ResearchMatchAlert_researcherId_fkey" FOREIGN KEY ("researcherId") REFERENCES "Researcher"("id") ON DELETE CASCADE ON UPDATE CASCADE;
