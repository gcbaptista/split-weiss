import "./globals.css";

import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { getLocale, getMessages } from "next-intl/server";

import { Providers } from "@/components/layout/providers";
import { getSiteUrl } from "@/lib/site-url";

const inter = Inter({ subsets: ["latin"] });
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-brand",
});

const description = "Don't split wise. Split Weiss.";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: { default: "SplitWeiss", template: "%s · SplitWeiss" },
  description,
  applicationName: "SplitWeiss",
  manifest: "/manifest.json",
  icons: { icon: { url: "/icon.svg", type: "image/svg+xml" }, apple: "/icon.svg" },
  openGraph: { type: "website", siteName: "SplitWeiss", title: "SplitWeiss", description },
  twitter: { card: "summary_large_image", title: "SplitWeiss", description },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SplitWeiss",
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

// ThemeColorMeta updates this tag client-side when the theme changes.
export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);

  return (
    <html lang={locale} suppressHydrationWarning>
      <body className={`${inter.className} ${spaceGrotesk.variable}`}>
        <Providers locale={locale} messages={messages}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
