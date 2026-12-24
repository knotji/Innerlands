import type { Metadata, Viewport } from "next";
import "@fontsource/trirong/thai-400.css";
import "@fontsource/trirong/thai-500.css";
import "@fontsource/trirong/latin-400.css";
import "@fontsource/trirong/latin-500.css";
import { siteDescription, siteName, siteSearch, siteTitle, siteUrl } from "@/lib/site";
import "./globals.css";

const image = { url: "/og/home", width: 1200, height: 630, alt: siteName };

export const viewport: Viewport = { themeColor: "#1f3640", viewportFit: "cover" };

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  // Search results get the longer wording. Link previews keep the short, warm one.
  title: siteTitle,
  description: siteSearch,
  applicationName: siteName,
  robots: { googleBot: { "max-image-preview": "large", "max-snippet": -1 } },
  // Set GOOGLE_SITE_VERIFICATION to prove ownership to Google Search Console without touching the code.
  verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
  appleWebApp: { capable: true, title: siteName, statusBarStyle: "black-translucent" },
  alternates: { canonical: "/" },
  openGraph: {
    title: siteName,
    description: siteDescription,
    siteName,
    url: "/",
    locale: "th_TH",
    type: "website",
    images: [image]
  },
  twitter: { card: "summary_large_image", title: siteName, description: siteDescription, images: [image] }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The first page marks <html> before React wakes up (see page.tsx), so that one difference is expected.
    <html lang="th" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
