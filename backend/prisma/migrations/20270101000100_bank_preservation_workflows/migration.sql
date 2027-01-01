-- STEMORA bank onboarding and donor preservation workflows.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'BANK';

CREATE TABLE "Bank" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "bankCode" TEXT NOT NULL,
  "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
  "approvedAt" TIMESTAMP(3),
  "approvedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Bank_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Bank_userId_key" ON "Bank"("userId");
CREATE UNIQUE INDEX "Bank_bankCode_key" ON "Bank"("bankCode");
CREATE INDEX "Bank_verificationStatus_idx" ON "Bank"("verificationStatus");
ALTER TABLE "Bank" ADD CONSTRAINT "Bank_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Bank" ADD CONSTRAINT "Bank_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "BankApplication" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "institutionName" TEXT NOT NULL,
  "registrationNumber" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "contactName" TEXT NOT NULL,
  "contactPhone" TEXT NOT NULL,
  "status" "ApplicantVerificationStatus" NOT NULL DEFAULT 'SUBMITTED',
  "reviewedAt" TIMESTAMP(3),
  "reviewedBy" TEXT,
  "reviewNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BankApplication_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BankApplication_userId_key" ON "BankApplication"("userId");
CREATE INDEX "BankApplication_status_createdAt_idx" ON "BankApplication"("status", "createdAt");
ALTER TABLE "BankApplication" ADD CONSTRAINT "BankApplication_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Sample" ADD COLUMN "bankId" TEXT;
CREATE INDEX "Sample_bankId_idx" ON "Sample"("bankId");
ALTER TABLE "Sample" ADD CONSTRAINT "Sample_bankId_fkey" FOREIGN KEY ("bankId") REFERENCES "Bank"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "PreservationRequest" (
  "id" TEXT NOT NULL,
  "donorId" TEXT NOT NULL,
  "bankId" TEXT NOT NULL,
  "sampleType" "SampleType" NOT NULL,
  "notes" TEXT,
  "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  "reviewedBy" TEXT,
  "decisionReason" TEXT,
  "appointmentAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PreservationRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PreservationRequest_donorId_status_idx" ON "PreservationRequest"("donorId", "status");
CREATE INDEX "PreservationRequest_bankId_status_idx" ON "PreservationRequest"("bankId", "status");
ALTER TABLE "PreservationRequest" ADD CONSTRAINT "PreservationRequest_donorId_fkey" FOREIGN KEY ("donorId") REFERENCES "Donor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PreservationRequest" ADD CONSTRAINT "PreservationRequest_bankId_fkey" FOREIGN KEY ("bankId") REFERENCES "Bank"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
