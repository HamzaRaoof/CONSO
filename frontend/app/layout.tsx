import type { Metadata, Viewport } from "next";
import { Inter_Tight } from "next/font/google";
import "./globals.css";

const interTight = Inter_Tight({ variable: "--font-inter-tight", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "Consentry",
  description: "Your data, your permission, your reward.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0e0e0e" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${interTight.variable} h-full antialiased`}>
      <body className="min-h-full">
        {/* Phone-width column: the app is a mobile web app even on a desktop screen. */}
        <div className="relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-bg">{children}</div>
      </body>
    </html>
  );
}
