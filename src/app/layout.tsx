import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "S.M.S Party Hall",
  description: "Premium event venue & business operations platform – bookings, payments, vendors, and financial analytics.",
  icons: {
    icon: "/logo.jpg",
    shortcut: "/logo.jpg",
    apple: "/logo.jpg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
