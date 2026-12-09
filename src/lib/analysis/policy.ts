/**
 * Service modes share one engine and differ in permissions, review steps and output labels.
 * Features whose legal permissibility is unclear (for example, lawyer referral or issuing a
 * "final" result) are off by default and must be enabled per deployment after legal review.
 */
import type { ServiceMode } from "./schema";
import { AI_NOTICE, DISCLAIMER } from "../types";

export type ModePolicy = {
  enabled: boolean;
  humanReviewRequired: boolean;
  reviewerRoles: ("LAWYER" | "INTERNAL_REVIEWER" | "USER")[];
  approvalSteps: number;
  /** Requires a legal check before it can be offered (lawyer referral, legal-practice rules). */
  needsLegalClearance: boolean;
};

export const MODE_POLICY: Record<ServiceMode, ModePolicy> = {
  SAAS: { enabled: true, humanReviewRequired: false, reviewerRoles: ["USER"], approvalSteps: 0, needsLegalClearance: false },
  LAWYER_REVIEW: { enabled: process.env.ENABLE_LAWYER_REVIEW === "1", humanReviewRequired: true, reviewerRoles: ["LAWYER"], approvalSteps: 1, needsLegalClearance: true },
  B2B: { enabled: process.env.ENABLE_B2B === "1", humanReviewRequired: true, reviewerRoles: ["INTERNAL_REVIEWER"], approvalSteps: 1, needsLegalClearance: false },
};

/** Labels match the actual review level. The two base labels always stay. */
export function reviewLabels(human: { status: "NOT_REVIEWED" | "IN_REVIEW" | "REVIEWED"; reviewer: string | null }): string[] {
  if (human.status === "REVIEWED") return [DISCLAIMER, "AI 초안 — 사람 확인 완료"];
  if (human.status === "IN_REVIEW") return [DISCLAIMER, "AI 초안 — 사람 확인 중"];
  return [DISCLAIMER, AI_NOTICE];
}
