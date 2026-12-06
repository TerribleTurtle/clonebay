import type { Metadata, Viewport } from "next";
import { Inter, Rajdhani, JetBrains_Mono } from "next/font/google";
import "./globals.css";

import { GlobalHeader } from "../components/GlobalHeader";
import { Footer } from "../components/Footer";
import { Toaster } from "../components/ui/Toaster";
import { StateInit } from "../components/StateInit";
import { LegacyDomainNotice } from "../components/LegacyDomainNotice";
import { SITE_URL } from "../config/constants";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const rajdhani = Rajdhani({
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-rajdhani",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Clone Bay | Unofficial Multibox Command Center",
  description: "An unofficial, open-source EVE Online dashboard I built to check skill queues, industry jobs, and planetary interaction across several characters in one place. It runs entirely in your browser with no backend.",
  openGraph: {
    title: "Clone Bay | Unofficial Multibox Command Center",
    description: "An unofficial, browser-only EVE Online dashboard for keeping an eye on several characters at once.",
    url: SITE_URL,
    siteName: "Clone Bay",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Clone Bay Command Center Preview",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Clone Bay | Unofficial Multibox Command Center",
    description: "An unofficial, browser-only EVE Online dashboard for keeping an eye on several characters at once.",
    images: ["/og-image.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <head>
        {/* CSP is sent as an HTTP header from out/_headers (see scripts/csp-hashes.mjs). */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebApplication",
              "name": "Clone Bay",
              "description": "Unofficial, browser-only EVE Online dashboard for tracking skill queues, industry jobs, and planetary interaction across multiple characters.",
              "applicationCategory": "GameUtility",
              "operatingSystem": "All",
              "url": SITE_URL
            })
          }}
        />
      </head>
      <body className={`${inter.variable} ${rajdhani.variable} ${jetbrainsMono.variable} min-h-full flex flex-col bg-eve-void text-zinc-50 font-sans`}>
        <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-4 focus:bg-zinc-950 focus:text-cyan-400 focus:border-cyan-500 focus:border">
          Skip to main content
        </a>
        <GlobalHeader />
        <main id="main-content" className="flex-1 w-full max-w-7xl 2xl:max-w-[1600px] mx-auto p-4 sm:p-6 flex flex-col">
          <LegacyDomainNotice>
            {children}
          </LegacyDomainNotice>
        </main>
        <Footer />
        <Toaster />
        <StateInit />
      </body>
    </html>
  );
}
