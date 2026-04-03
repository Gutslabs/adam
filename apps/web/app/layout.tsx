import type { Metadata } from "next";
import { Space_Grotesk, Space_Mono } from "next/font/google";

import { AppKitProvider } from "@/components/providers/appkit-provider";

import "./globals.css";

const bodyFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500", "700"],
});

const monoFont = Space_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "Adam Dashboard",
  description: "Operational dashboard for Adam's GitHub, payout, and treasury flow",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${bodyFont.variable} ${monoFont.variable}`}>
        <AppKitProvider>{children}</AppKitProvider>
      </body>
    </html>
  );
}
