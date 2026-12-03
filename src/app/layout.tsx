import type { Metadata, Viewport } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import { Providers } from "@/components/providers";
import { Tracking } from "@/components/tracking";
import { getSetting } from "@/server/settings";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "vietnamese"], display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSetting("site").catch(() => null);
  return {
    title: { default: site?.seoTitle ?? "sharejob.vn", template: `%s · ${site?.name ?? "sharejob.vn"}` },
    description: site?.seoDescription,
    metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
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
    <html lang="vi" suppressHydrationWarning>
      <body className={`${inter.variable} ${geistMono.variable} antialiased`}>
        <Providers>
          {children}
          <Tracking />
        </Providers>
      </body>
    </html>
  );
}
