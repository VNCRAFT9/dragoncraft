import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const bp = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: "DRAGONCRAFT — Sinh tồn rồng & tháp kiểu RLCraft",
  description: "Game voxel 3D sinh tồn trên trình duyệt: rồng, tháp, lâu đài, thế giới ngẫu nhiên, chơi cùng bạn bè, hỗ trợ điện thoại.",
  manifest: bp + "/manifest.webmanifest",
  icons: {
    icon: [{ url: bp + "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: bp + "/images/apple-touch-icon.png" }],
  },
  appleWebApp: {
    capable: true,
    title: "DragonCraft",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#050814",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body className="bg-slate-950 text-white antialiased">{children}</body>
    </html>
  );
}
