import type { Metadata } from "next";
import { Geist_Mono, Quicksand } from "next/font/google";
import { AppProviders } from "@/components/providers/AppProviders";
import "./globals.css";

const quicksand = Quicksand({
  variable: "--font-quicksand",
  subsets: ["latin", "vietnamese"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "GU Team · Video Studio",
  description: "Lưu video của team và đăng lên TikTok, Instagram, YouTube và Facebook.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${quicksand.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
