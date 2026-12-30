CREATE TYPE "ApplicantType" AS ENUM ('RESEARCHER', 'PATIENT');
CREATE TYPE "ApplicantVerificationStatus" AS ENUM ('SUBMITTED', 'IDENTITY_VERIFIED', 'MEDICAL_CLEARED', 'APPROVED', 'REJECTED', 'NEEDS_INFORMATION');
CREATE TABLE "ApplicantVerification" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "applicantType" "ApplicantType" NOT NULL,
  "status" "ApplicantVerificationStatus" NOT NULL DEFAULT 'SUBMITTED',
  "documentHashes" JSONB NOT NULL,
  "privateStorageKeys" JSONB NOT NULL,
  "institutionName" TEXT,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  "reviewedBy" TEXT,
  "reviewNote" TEXT,
  "blockchainTxHash" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ApplicantVerification_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ApplicantVerification_userId_status_idx" ON "ApplicantVerification"("userId", "status");
CREATE INDEX "ApplicantVerification_applicantType_status_idx" ON "ApplicantVerification"("applicantType", "status");
ALTER TABLE "ApplicantVerification" ADD CONSTRAINT "ApplicantVerification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
