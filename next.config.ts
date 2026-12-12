import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  allowedDevOrigins: [
    "localhost:3000",
    "127.0.0.1:3000",
    "*.vercel.app",
  ],
  serverExternalPackages: ["mssql", "sql.js", "@prisma/client"],
  experimental: {
    serverActions: {
      allowedOrigins: [
        "localhost:3000",
        "127.0.0.1:3000",
        "*.vercel.app",
      ],
    },
  },
};

export default nextConfig;
