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
    title: { default: site?.seoTitle ?? "AI-CV by noti.vn", template: `%s · ${site?.name ?? "AI-CV"}` },
    description: site?.seoDescription,
    metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
    openGraph: { images: ["/brand/logo.png"], locale: "vi_VN", type: "website" },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcfaf9" },
    { media: "(prefers-color-scheme: dark)", color: "#141010" },
  ],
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
