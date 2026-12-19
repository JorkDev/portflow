import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.PORTFLOW_CONTAINER_BUILD === "true"
    ? { output: "standalone" as const }
    : {}),
  allowedDevOrigins: [
    "3010--main--dev--jorkdev-projects.devjork.com",
  ],

  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.PORTFLOW_API_ORIGIN ?? "http://127.0.0.1:8010"}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
