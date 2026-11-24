import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  distDir: process.platform === "win32" ? ".next-capy" : ".next",
};

export default nextConfig;
