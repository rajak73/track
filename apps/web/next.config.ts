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
};

export default nextConfig;
