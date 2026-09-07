import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@growthos/shared",
    "@growthos/db",
    "@growthos/ai",
    "@growthos/integrations",
    "@growthos/rendering",
    "@growthos/analytics",
    "@growthos/core",
    "@growthos/jobs",
  ],
  serverExternalPackages: [
    "@prisma/client",
    "sharp",
    "ffmpeg-static",
    "bullmq",
    "ioredis",
    "bcryptjs",
  ],
  experimental: {
    serverActions: { bodySizeLimit: "25mb" },
  },
  images: { remotePatterns: [] },
  typescript: { ignoreBuildErrors: false },
  eslint: { ignoreDuringBuilds: true },
  output: "standalone",
  outputFileTracingRoot: new URL("../../", import.meta.url).pathname,
  // Next traces JavaScript imports, so ffmpeg-static's index.js is bundled but the 45 MB binary it
  // points at is not — and every video render then fails in the deployed artefact while working
  // fine under `next start`. Name the binary explicitly so it ships with the server.
  outputFileTracingIncludes: {
    "/**": ["../../node_modules/.pnpm/ffmpeg-static@*/node_modules/ffmpeg-static/ffmpeg"],
  },
};

export default nextConfig;
