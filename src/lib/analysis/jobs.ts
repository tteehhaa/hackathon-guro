/**
 * Idempotent analysis jobs.
 * - idempotency key (request resend) is separate from input_hash (content identity).
 * - one logical job per (owner, idempotency key), enforced by the store (UNIQUE in DB).
 * - results are append-only versions per (owner, document); nothing is overwritten.
 * - a model result is kept on the job before the analysis is saved, so a failed save
 *   is recovered on retry without a second model call; billing is recorded once per job.
 */
import { sha256Hex } from "../sha256";
import { redactForStorage } from "./engine";
import { JOB_STATUSES, validateAnalysis, type AnalysisV2, type JobStatus } from "./schema";

export type JobRequest = {
  ownerId: string;
  documentId: string;
  reviewingParty: string;
  governingLaw: string | null;
  purpose: string | null;
  settings: Record<string, string | number | boolean | null>;
  engine: { model: string; prompt: string; ruleset: string; schema: string };
  /** Set only when the user explicitly asks for a re-analysis. */
  reanalyzeNonce?: string | null;
};

export type CallRecord = { attempt: number; ok: boolean; costUnits: number; startedAt: string; endedAt: string; error: string | null };

export type Job = {
  id: string;
  ownerId: string;
  idempotencyKey: string;
  requestHash: string;
  documentId: string;
  status: JobStatus;
  attempts: number;
  maxAttempts: number;
  error: string | null;
  analysisId: string | null;
  pendingResult: AnalysisV2 | null;
  calls: CallRecord[];
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
};

export type HumanRevision = {
  analysisId: string;
  reviewer: string;
  reviewerRole: "LAWYER" | "INTERNAL_REVIEWER" | "USER";
  /** Edits are stored beside the AI draft; the AI result is never modified. */
  patch: Record<string, unknown>;
  approved: boolean;
  note: string | null;
  createdAt: string;
};

export interface JobStore {
  /** Atomically returns the job for (owner, key), creating it if absent. */
  getOrCreate(init: Omit<Job, "id" | "createdAt">): Promise<{ job: Job; created: boolean }>;
  get(ownerId: string, jobId: string): Promise<Job | null>;
  /** Compare-and-set to RUNNING (attempts + 1). Returns null when another worker holds it. */
  claim(jobId: string, from: JobStatus[], leaseMs: number): Promise<Job | null>;
  update(jobId: string, patch: Partial<Job>): Promise<void>;
  /** Saves a new version for (owner, document). Idempotent per job id. Assigns analysis_version and analysis_id. */
  saveAnalysis(ownerId: string, jobId: string, analysis: AnalysisV2): Promise<AnalysisV2>;
  getAnalysis(ownerId: string, analysisId: string): Promise<AnalysisV2 | null>;
  listAnalyses(ownerId: string, documentId: string): Promise<AnalysisV2[]>;
  /** Returns false if this job was already charged. */
  recordCharge(ownerId: string, jobId: string, units: number): Promise<boolean>;
  addHumanRevision(ownerId: string, revision: HumanRevision): Promise<void>;
  listHumanRevisions(ownerId: string, analysisId: string): Promise<HumanRevision[]>;
}

export class IdempotencyConflictError extends Error {
  constructor() {
    super("idempotency key reused with a different request");
  }
}

export function requestHash(req: JobRequest): string {
  return sha256Hex(JSON.stringify([req.ownerId, req.documentId, req.reviewingParty, req.governingLaw, req.purpose, req.settings, req.engine, req.reanalyzeNonce ?? null]));
}

/** Derived key when the client sends none. Any change in party, law, purpose, settings or engine version yields a new job. */
export function deriveIdempotencyKey(req: JobRequest): string {
  return `auto_${requestHash(req).slice(0, 40)}`;
}

/* ---------------- In-memory store (single process; JS turns make each method atomic) ---------------- */

export class MemoryJobStore implements JobStore {
  private jobs = new Map<string, Job>();
  private byKey = new Map<string, string>();
  private analyses = new Map<string, AnalysisV2>();
  private analysisByJob = new Map<string, string>();
  private versions = new Map<string, number>();
  private charges = new Map<string, number>();
  private revisions: (HumanRevision & { ownerId: string })[] = [];
  private seq = 0;
  /** Test hook: fail the next N saves after the model call. */
  failNextSaves = 0;

  async getOrCreate(init: Omit<Job, "id" | "createdAt">) {
    const k = `${init.ownerId}\u0000${init.idempotencyKey}`;
    const found = this.byKey.get(k);
    if (found) return { job: structuredClone(this.jobs.get(found)!), created: false };
    const job: Job = { ...init, id: `job_${++this.seq}`, createdAt: new Date().toISOString() };
    this.jobs.set(job.id, job);
    this.byKey.set(k, job.id);
    return { job: structuredClone(job), created: true };
  }

  async get(ownerId: string, jobId: string) {
    const job = this.jobs.get(jobId);
    return job && job.ownerId === ownerId ? structuredClone(job) : null;
  }

  async claim(jobId: string, from: JobStatus[], leaseMs: number) {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    const stale = job.status === "RUNNING" && job.startedAt !== null && Date.now() - Date.parse(job.startedAt) > leaseMs;
    if (!from.includes(job.status) && !stale) return null;
    job.status = "RUNNING";
    job.attempts += 1;
    job.startedAt = new Date().toISOString();
    return structuredClone(job);
  }

  async update(jobId: string, patch: Partial<Job>) {
    const job = this.jobs.get(jobId);
    if (job) Object.assign(job, structuredClone(patch));
  }

  async saveAnalysis(ownerId: string, jobId: string, analysis: AnalysisV2) {
    if (this.failNextSaves > 0) {
      this.failNextSaves -= 1;
      throw new Error("simulated save failure");
    }
    const existing = this.analysisByJob.get(jobId);
    if (existing) return structuredClone(this.analyses.get(existing)!);
    const docKey = `${ownerId}\u0000${analysis.document_id}`;
    const version = (this.versions.get(docKey) ?? 0) + 1;
    this.versions.set(docKey, version);
    const saved = { ...redactForStorage(analysis), analysis_version: version, analysis_id: `${analysis.analysis_id.replace(/_v\d+$/, "")}_v${version}` };
    this.analyses.set(`${ownerId}\u0000${saved.analysis_id}`, saved);
    this.analysisByJob.set(jobId, `${ownerId}\u0000${saved.analysis_id}`);
    return structuredClone(saved);
  }

  async getAnalysis(ownerId: string, analysisId: string) {
    const found = this.analyses.get(`${ownerId}\u0000${analysisId}`);
    return found ? structuredClone(found) : null;
  }

  async listAnalyses(ownerId: string, documentId: string) {
    return [...this.analyses.entries()]
      .filter(([k, a]) => k.startsWith(`${ownerId}\u0000`) && a.document_id === documentId)
      .map(([, a]) => structuredClone(a))
      .sort((a, b) => a.analysis_version - b.analysis_version);
  }

  async recordCharge(_ownerId: string, jobId: string, units: number) {
    if (this.charges.has(jobId)) return false;
    this.charges.set(jobId, units);
    return true;
  }

  chargeCount() {
    return this.charges.size;
  }

  async addHumanRevision(ownerId: string, revision: HumanRevision) {
    this.revisions.push({ ...structuredClone(revision), ownerId });
  }

  async listHumanRevisions(ownerId: string, analysisId: string) {
    return this.revisions.filter((r) => r.ownerId === ownerId && r.analysisId === analysisId).map((r) => { const copy: HumanRevision & { ownerId?: string } = structuredClone(r); delete copy.ownerId; return copy; });
  }
}

/* ---------------- Orchestration ---------------- */

export type Runner = () => Promise<{ analysis: AnalysisV2; costUnits: number }>;

export type SubmitResult = {
  job: Job;
  analysis: AnalysisV2 | null;
  /** true when this call returned an existing job instead of doing new work. */
  replayed: boolean;
};

const LEASE_MS = 90_000;
const inProcess = new Map<string, Promise<SubmitResult>>();

async function execute(store: JobStore, job: Job, runner: Runner): Promise<SubmitResult> {
  const claimed = await store.claim(job.id, ["QUEUED", "RETRY_PENDING"], LEASE_MS);
  if (!claimed) return { job: (await store.get(job.ownerId, job.id)) ?? job, analysis: null, replayed: true };
  let result = claimed.pendingResult;
  const calls = [...claimed.calls];
  try {
    if (!result) {
      const startedAt = new Date().toISOString();
      try {
        const out = await runner();
        const check = validateAnalysis(out.analysis);
        if (!check.ok) throw new Error(`schema: ${check.errors.slice(0, 3).join("; ")}`);
        calls.push({ attempt: claimed.attempts, ok: true, costUnits: out.costUnits, startedAt, endedAt: new Date().toISOString(), error: null });
        result = out.analysis;
        // Keep the model result on the job before saving: a failed save is retried without a new call.
        await store.update(claimed.id, { pendingResult: result, calls });
      } catch (error) {
        calls.push({ attempt: claimed.attempts, ok: false, costUnits: 0, startedAt, endedAt: new Date().toISOString(), error: String((error as Error).message ?? error).slice(0, 200) });
        throw error;
      }
    }
    const saved = await store.saveAnalysis(claimed.ownerId, claimed.id, result);
    const cost = calls.filter((c) => c.ok).reduce((sum, c) => sum + c.costUnits, 0);
    await store.recordCharge(claimed.ownerId, claimed.id, cost);
    const done = { status: "COMPLETED" as const, analysisId: saved.analysis_id, pendingResult: null, completedAt: new Date().toISOString(), error: null, calls };
    await store.update(claimed.id, done);
    return { job: { ...claimed, ...done }, analysis: saved, replayed: false };
  } catch (error) {
    const status: JobStatus = claimed.attempts < claimed.maxAttempts ? "RETRY_PENDING" : "FAILED";
    const patch = { status, error: String((error as Error).message ?? error).slice(0, 200), calls };
    await store.update(claimed.id, patch);
    return { job: { ...claimed, ...patch, pendingResult: result ?? claimed.pendingResult }, analysis: null, replayed: false };
  }
}

export async function submitAnalysis(
  store: JobStore,
  req: JobRequest,
  runner: Runner,
  options: { idempotencyKey?: string | null; maxAttempts?: number; wait?: boolean } = {},
): Promise<SubmitResult> {
  const hash = requestHash(req);
  const key = options.idempotencyKey || deriveIdempotencyKey(req);
  const { job, created } = await store.getOrCreate({
    ownerId: req.ownerId,
    idempotencyKey: key,
    requestHash: hash,
    documentId: req.documentId,
    status: "QUEUED",
    attempts: 0,
    maxAttempts: options.maxAttempts ?? 3,
    error: null,
    analysisId: null,
    pendingResult: null,
    calls: [],
    startedAt: null,
    completedAt: null,
  });
  if (job.requestHash !== hash) throw new IdempotencyConflictError();
  if (job.status === "COMPLETED") {
    return { job, analysis: job.analysisId ? await store.getAnalysis(req.ownerId, job.analysisId) : null, replayed: true };
  }
  const running = inProcess.get(job.id);
  if (!created && (job.status === "RUNNING" || job.status === "QUEUED")) {
    if (options.wait && running) return { ...(await running), replayed: true };
    return { job, analysis: null, replayed: true };
  }
  if (job.status === "FAILED") return { job, analysis: null, replayed: true };
  const task = execute(store, job, runner);
  inProcess.set(job.id, task);
  try {
    const out = await task;
    return created ? out : { ...out, replayed: false };
  } finally {
    inProcess.delete(job.id);
  }
}

export function isJobStatus(value: unknown): value is JobStatus {
  return typeof value === "string" && (JOB_STATUSES as readonly string[]).includes(value);
}
