import type { Metadata, Viewport } from "next";
import "@fontsource/trirong/thai-400.css";
import "@fontsource/trirong/thai-500.css";
import "@fontsource/trirong/latin-400.css";
import "@fontsource/trirong/latin-500.css";
import { siteDescription, siteName, siteUrl } from "@/lib/site";
import "./globals.css";

const image = { url: "/og/home", width: 1200, height: 630, alt: siteName };

export const viewport: Viewport = { themeColor: "#1f3640", viewportFit: "cover" };

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: siteName,
  description: siteDescription,
  applicationName: siteName,
  appleWebApp: { capable: true, title: siteName, statusBarStyle: "black-translucent" },
  alternates: { canonical: "/" },
  openGraph: {
    title: siteName,
    description: siteDescription,
    siteName,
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
