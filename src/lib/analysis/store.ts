import { MemoryJobStore, type JobStore } from "./jobs";

const holder = globalThis as unknown as { analysisStore?: JobStore };

/** Memory store by default (no-store friendly, per process). ANALYSIS_STORE=db uses Postgres with UNIQUE constraints. */
export async function analysisStore(): Promise<JobStore> {
  if (holder.analysisStore) return holder.analysisStore;
  if (process.env.ANALYSIS_STORE === "db" && process.env.DATABASE_URL) {
    const { PrismaJobStore } = await import("./prisma-store");
    holder.analysisStore = new PrismaJobStore();
  } else {
    holder.analysisStore = new MemoryJobStore();
  }
  return holder.analysisStore;
}
