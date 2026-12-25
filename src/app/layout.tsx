import type { Metadata } from "next";
import { Big_Shoulders, Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";

const notoSansTC = localFont({
  src: "./fonts/noto-sans-tc.woff2",
  weight: "500 900",
  style: "normal",
  variable: "--font-noto",
  display: "swap",
  fallback: ["PingFang TC", "Microsoft JhengHei", "sans-serif"],
  adjustFontFallback: false,
});

const bigShoulders = Big_Shoulders({
  subsets: ["latin"],
  weight: "variable",
  axes: ["opsz"],
  variable: "--font-big-shoulders",
  display: "swap",
  fallback: [],
  adjustFontFallback: false,
});

// Only the profile panel's share code uses it, so don't load it with the page.
const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  preload: false,
});

export const metadata: Metadata = {
  title: "FFXIV 水晶商城清單",
  description: "FFXIV 繁體中文版水晶商城商品清單與購買追蹤",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-TW"
      className={`dark ${notoSansTC.variable} ${bigShoulders.variable} ${geistMono.variable}`}
    >
      <body className="min-h-screen font-sans font-medium text-parchment">
        {children}
      </body>
    </html>
  );
}
