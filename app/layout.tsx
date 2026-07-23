import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "有声书导演工作台 | The Director's Studio - Gemini-TTS",
  description: "基于 Google Cloud Gemini-TTS 技术的下一代高保真分轨有声书导演工作室，支持多角色音色分轨、智能情感Prompt控制与Canvas流体波形监控。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full w-full overflow-hidden antialiased`}
    >
      <body className="h-full w-full overflow-hidden m-0 p-0 flex flex-col bg-[#060913] text-gray-200">{children}</body>
    </html>
  );
}
