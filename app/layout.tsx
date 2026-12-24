import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Booth3D AI Studio",
  description: "AI-assisted exhibition booth design and 3D editing studio."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
