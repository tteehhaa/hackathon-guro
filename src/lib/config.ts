export function llmConfig() {
  const key = process.env.REVIEW_LLM_API_KEY?.trim() ?? "";
  const provider = (process.env.REVIEW_LLM_PROVIDER || "gemini").trim().toLowerCase();
  const forceMock = process.env.REVIEW_FORCE_MOCK === "1";
  const model = process.env.REVIEW_LLM_MODEL?.trim() || "gemini-3.8-flash";
  const extractModel = process.env.REVIEW_EXTRACT_MODEL?.trim() || "gemini-3.5-flash-lite";
  const live = Boolean(key) && !forceMock && provider === "gemini";
  return {
    key,
    provider,
    forceMock,
    model,
    extractModel,
    live,
    screenAi: process.env.REVIEW_SCREEN_AI === "1",
  };
}
