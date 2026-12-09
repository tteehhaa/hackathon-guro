import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/sample": ["./data/samples/**/*"],
    "/api/review": ["./data/samples/**/*", "./data/prompts/**/*"],
    "/api/admin/ai-test": ["./data/samples/**/*", "./data/prompts/**/*"],
    "/api/screen": ["./data/prompts/**/*"],
    "/api/extract": ["./data/prompts/**/*"],
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
