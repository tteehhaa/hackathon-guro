-- CreateEnum
CREATE TYPE "AnalysisJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'RETRY_PENDING');

-- CreateTable
CREATE TABLE "AnalysisJob" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "status" "AnalysisJobStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "error" TEXT,
    "analysisId" TEXT,
    "pendingResult" JSONB,
    "calls" JSONB NOT NULL DEFAULT '[]',
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnalysisJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalysisRecord" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "jobId" TEXT NOT NULL,
    "inputHash" TEXT NOT NULL,
    "documentHash" TEXT NOT NULL,
    "reviewingParty" TEXT NOT NULL,
    "governingLaw" TEXT,
    "purpose" TEXT,
    "serviceMode" TEXT NOT NULL,
    "modelVersion" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "rulesetVersion" TEXT NOT NULL,
    "schemaVersion" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalysisRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalysisCharge" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "units" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalysisCharge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalysisHumanRevision" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "analysisId" TEXT NOT NULL,
    "reviewer" TEXT NOT NULL,
    "reviewerRole" TEXT NOT NULL,
    "patch" JSONB NOT NULL,
    "approved" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalysisHumanRevision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AnalysisJob_ownerId_documentId_idx" ON "AnalysisJob"("ownerId", "documentId");

-- CreateIndex
CREATE UNIQUE INDEX "AnalysisJob_ownerId_idempotencyKey_key" ON "AnalysisJob"("ownerId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "AnalysisRecord_jobId_key" ON "AnalysisRecord"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "AnalysisRecord_ownerId_documentId_version_key" ON "AnalysisRecord"("ownerId", "documentId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "AnalysisCharge_jobId_key" ON "AnalysisCharge"("jobId");

-- CreateIndex
CREATE INDEX "AnalysisHumanRevision_ownerId_analysisId_idx" ON "AnalysisHumanRevision"("ownerId", "analysisId");

