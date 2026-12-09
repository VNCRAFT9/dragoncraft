import type { NextConfig } from "next";

// NEXT_OUTPUT=export → build tĩnh cho GitHub Pages (không có API máy chủ)
// NEXT_PUBLIC_BASE_PATH → tiền tố thư mục khi deploy Pages (vd: /dragoncraft)
const isExport = process.env.NEXT_OUTPUT === "export";

const nextConfig: NextConfig = {
  ...(isExport
    ? {
        output: "export" as const,
        basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
        images: { unoptimized: true },
      }
    : {}),
};

export default nextConfig;
