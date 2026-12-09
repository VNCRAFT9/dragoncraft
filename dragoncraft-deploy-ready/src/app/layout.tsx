import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "DRAGONCRAFT — Sinh tồn rồng & tháp kiểu RLCraft",
  description: "Game voxel 3D sinh tồn trên trình duyệt: rồng, tháp, lâu đài, thế giới ngẫu nhiên, chơi cùng bạn bè, hỗ trợ điện thoại.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#050814",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body className="bg-slate-950 text-white antialiased">{children}</body>
    </html>
  );
}
