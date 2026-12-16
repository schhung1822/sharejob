import type { Metadata, Viewport } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import { Providers } from "@/components/providers";
import { Tracking } from "@/components/tracking";
import { getSetting } from "@/server/settings";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "vietnamese"], display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });

/** Địa chỉ gốc của trang: APP_URL; trên Vercel chưa đặt APP_URL thì lấy tên miền chính của dự án. */
function siteBaseUrl(): string {
  if (process.env.APP_URL) return process.env.APP_URL;
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  return vercel ? `https://${vercel}` : "http://localhost:3000";
}

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSetting("site").catch(() => null);
  return {
    title: { default: site?.seoTitle ?? "sharejob.vn", template: `%s · ${site?.name ?? "sharejob.vn"}` },
    description: site?.seoDescription,
    metadataBase: new URL(siteBaseUrl()),
    openGraph: { images: ["/brand/sharejob-og.png"], locale: "vi_VN", type: "website" },
  };
}

export const viewport: Viewport = {
  // Giao diện mặc định là sáng kể cả khi máy ở chế độ tối (người dùng tự đổi bằng phím d hoặc menu)
  themeColor: "#f5f6f8",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" suppressHydrationWarning data-scroll-behavior="smooth">
      <body className={`${inter.variable} ${geistMono.variable} antialiased`}>
        <Providers>
          {children}
          <Tracking />
        </Providers>
      </body>
    </html>
  );
}
