import type { Metadata, Viewport } from "next";
import { Golos_Text } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const golos = Golos_Text({ subsets: ["cyrillic", "latin"], variable: "--font-golos" });

export const metadata: Metadata = {
  title: "Prosto: official letters in plain words",
  description: "Prosto explains official letters, bills and notices in plain words and lists what to do and by when.",
  appleWebApp: { capable: true, title: "Prosto" },
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
};

export const viewport: Viewport = { themeColor: "#f2f6f4", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uk" className={golos.variable} suppressHydrationWarning>
      <body className="font-sans">{children}</body>
    </html>
  );
}
