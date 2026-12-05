import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Revenue room · Gong reference",
  description:
    "An illustrative revenue intelligence workspace powered entirely by fictional, synthetic sales-call data.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
