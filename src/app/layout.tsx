import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "TwinMind AI — Your Business. Your AI Workforce. One Intelligent Platform.",
  description:
    "Enterprise AI Workforce & Business Automation Platform powered by Digital Twins, specialized AI agents, grounded knowledge search, voice chat, and automated workflows.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.variable} font-sans antialiased bg-[#050a18] text-slate-100 min-h-screen`}>
        {children}
      </body>
    </html>
  );
}
