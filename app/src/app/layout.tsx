import type { Metadata } from "next";
import { WebMCPProvider } from "@/components/agent/WebMCPProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "DreamForge",
  icons: { icon: "/dreamforge.svg" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // This layout wraps [locale]/layout.tsx which handles <html> and <body>
  return (
    <>
      <WebMCPProvider />
      {children}
    </>
  );
}
