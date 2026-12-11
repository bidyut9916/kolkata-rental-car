import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/toast";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { env } from "@/lib/env";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_APP_URL),
  title: {
    default: "Kolkata Car Rental | Self-Drive Cars in Kolkata",
    template: "%s | Kolkata Car Rental",
  },
  description: "Book a self-drive car in Kolkata. Compare cars, pickup locations, and daily prices, then explore the City of Joy at your own pace.",
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "Kolkata Car Rental",
    title: "Kolkata Car Rental | Self-Drive Cars in Kolkata",
    description: "Book a self-drive car in Kolkata and explore the City of Joy at your own pace.",
    images: [{ url: "/images/Kolkata_-City-of-Joy-Collage.webp", width: 1672, height: 940, alt: "Kolkata City of Joy collage" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Kolkata Car Rental | Self-Drive Cars in Kolkata",
    description: "Book a self-drive car in Kolkata and explore the City of Joy at your own pace.",
    images: ["/images/Kolkata_-City-of-Joy-Collage.webp"],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" className={geistSans.variable}>
      <body><ToastProvider>{children}</ToastProvider><SpeedInsights /></body>
    </html>
  );
}
