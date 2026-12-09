/**
 * Postgres-backed JobStore. Uniqueness is enforced by DB constraints:
 * (ownerId, idempotencyKey) on jobs, (ownerId, documentId, version) and jobId on records, jobId on charges.
 * Enabled only with ANALYSIS_STORE=db. Not exercised by the local test run (no database in CI here).
 */
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "../prisma";
import { redactForStorage } from "./engine";
import type { HumanRevision, Job, JobStore } from "./jobs";
import type { AnalysisV2, JobStatus } from "./schema";

type Row = {
  id: string; ownerId: string; idempotencyKey: string; requestHash: string; documentId: string; status: JobStatus;
  attempts: number; maxAttempts: number; error: string | null; analysisId: string | null; pendingResult: unknown;
  calls: unknown; createdAt: Date; startedAt: Date | null; completedAt: Date | null;
};

const isUnique = (error: unknown) => typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
const iso = (d: Date | null) => (d ? d.toISOString() : null);
const toJob = (r: Row): Job => ({
  ...r,
  pendingResult: (r.pendingResult as AnalysisV2 | null) ?? null,
  calls: (r.calls as Job["calls"]) ?? [],
  createdAt: r.createdAt.toISOString(),
  startedAt: iso(r.startedAt),
  completedAt: iso(r.completedAt),
});
// Prisma JSON input: plain JSON values only.
const asJson = (v: unknown) => JSON.parse(JSON.stringify(v));

export class PrismaJobStore implements JobStore {
  private db = getPrisma();

  async getOrCreate(init: Omit<Job, "id" | "createdAt">) {
    const where = { ownerId_idempotencyKey: { ownerId: init.ownerId, idempotencyKey: init.idempotencyKey } };
    const found = await this.db.analysisJob.findUnique({ where });
    if (found) return { job: toJob(found as Row), created: false };
    try {
      const row = await this.db.analysisJob.create({
        data: { ownerId: init.ownerId, idempotencyKey: init.idempotencyKey, requestHash: init.requestHash, documentId: init.documentId, status: init.status, maxAttempts: init.maxAttempts },
      });
      return { job: toJob(row as Row), created: true };
    } catch (error) {
      if (!isUnique(error)) throw error;
      const row = await this.db.analysisJob.findUniqueOrThrow({ where });
      return { job: toJob(row as Row), created: false };
    }
  }

  async get(ownerId: string, jobId: string) {
    const row = await this.db.analysisJob.findFirst({ where: { id: jobId, ownerId } });
    return row ? toJob(row as Row) : null;
  }

  async claim(jobId: string, from: JobStatus[], leaseMs: number) {
    const staleBefore = new Date(Date.now() - leaseMs);
    const { count } = await this.db.analysisJob.updateMany({
      where: { id: jobId, OR: [{ status: { in: from } }, { status: "RUNNING", startedAt: { lt: staleBefore } }] },
      data: { status: "RUNNING", attempts: { increment: 1 }, startedAt: new Date() },
    });
    if (count !== 1) return null;
    const row = await this.db.analysisJob.findUnique({ where: { id: jobId } });
    return row ? toJob(row as Row) : null;
  }

  async update(jobId: string, patch: Partial<Job>) {
    const data: Record<string, unknown> = {};
    for (const key of ["status", "error", "analysisId", "attempts"] as const) if (key in patch) data[key] = patch[key];
    if ("pendingResult" in patch) data.pendingResult = patch.pendingResult === null ? Prisma.DbNull : asJson(patch.pendingResult);
    if ("calls" in patch) data.calls = asJson(patch.calls);
    if ("completedAt" in patch) data.completedAt = patch.completedAt ? new Date(patch.completedAt) : null;
    await this.db.analysisJob.update({ where: { id: jobId }, data });
  }

  async saveAnalysis(ownerId: string, jobId: string, analysis: AnalysisV2) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const existing = await this.db.analysisRecord.findUnique({ where: { jobId } });
      if (existing) return existing.result as unknown as AnalysisV2;
      const last = await this.db.analysisRecord.findFirst({ where: { ownerId, documentId: analysis.document_id }, orderBy: { version: "desc" }, select: { version: true } });
      const version = (last?.version ?? 0) + 1;
      const saved: AnalysisV2 = { ...redactForStorage(analysis), analysis_version: version, analysis_id: `${analysis.analysis_id.replace(/_v\d+$/, "")}_v${version}` };
      try {
        await this.db.analysisRecord.create({
          data: {
            id: saved.analysis_id, ownerId, documentId: saved.document_id, version, jobId,
            inputHash: saved.audit.input_hash, documentHash: saved.audit.document_hash,
            reviewingParty: saved.review_context.reviewing_party, governingLaw: saved.review_context.governing_law,
            purpose: saved.review_context.purpose, serviceMode: saved.review_context.service_mode,
            modelVersion: saved.engine.model_version, promptVersion: saved.engine.prompt_version,
            rulesetVersion: saved.engine.ruleset_version, schemaVersion: saved.engine.schema_version,
            result: asJson(saved),
          },
        });
        return saved;
      } catch (error) {
        if (!isUnique(error)) throw error; // version race or same job: loop re-reads
      }
    }
    throw new Error("could not allocate analysis version");
  }

  async getAnalysis(ownerId: string, analysisId: string) {
    const row = await this.db.analysisRecord.findFirst({ where: { id: analysisId, ownerId } });
    return row ? (row.result as unknown as AnalysisV2) : null;
  }

  async listAnalyses(ownerId: string, documentId: string) {
    const rows = await this.db.analysisRecord.findMany({ where: { ownerId, documentId }, orderBy: { version: "asc" } });
    return rows.map((r) => r.result as unknown as AnalysisV2);
  }

  async recordCharge(ownerId: string, jobId: string, units: number) {
    try {
      await this.db.analysisCharge.create({ data: { ownerId, jobId, units } });
      return true;
    } catch (error) {
      if (isUnique(error)) return false;
      throw error;
    }
  }

  async addHumanRevision(ownerId: string, r: HumanRevision) {
    await this.db.analysisHumanRevision.create({
      data: { ownerId, analysisId: r.analysisId, reviewer: r.reviewer, reviewerRole: r.reviewerRole, patch: asJson(r.patch), approved: r.approved, note: r.note },
    });
  }

  async listHumanRevisions(ownerId: string, analysisId: string) {
    const rows = await this.db.analysisHumanRevision.findMany({ where: { ownerId, analysisId }, orderBy: { createdAt: "asc" } });
    return rows.map((r) => ({
      analysisId: r.analysisId, reviewer: r.reviewer, reviewerRole: r.reviewerRole as HumanRevision["reviewerRole"],
      patch: r.patch as Record<string, unknown>, approved: r.approved, note: r.note, createdAt: r.createdAt.toISOString(),
    }));
  }
}
