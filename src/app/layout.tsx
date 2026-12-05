import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import VisitorTracker from "@/components/analytics/VisitorTracker";
import { getServerPublicLang } from "@/lib/i18n/server-lang";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://sales.cristianvaduva.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Cristian Văduva | Private Real Estate, Insurance & Financial Advisory",
    template: "%s | Cristian Văduva",
  },
  description:
    "Consultanță imobiliară privată, reprezentare exclusivă, intermediere în asigurări și consultanță de creditare în București și piețele internaționale partenere.",
  alternates: {
    canonical: "./",
    languages: {
      ro: `${SITE_URL}?lang=ro`,
      en: `${SITE_URL}?lang=en`,
      "x-default": SITE_URL,
    },
  },
  openGraph: {
    title: "Cristian Văduva | Private Real Estate, Insurance & Financial Advisory",
    description:
      "Consultanță imobiliară privată, reprezentare exclusivă, intermediere în asigurări și consultanță de creditare.",
    url: SITE_URL,
    siteName: "Cristian Văduva Private Advisory",
    locale: "ro_RO",
    alternateLocale: ["en_US"],
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Cristian Văduva | Private Advisory",
    description:
      "Consultanță imobiliară privată, intermediere în asigurări și consultanță financiară.",
  },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const lang = await getServerPublicLang();

  return (
    <html
      lang={lang}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Suspense fallback={null}>
          <VisitorTracker />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
