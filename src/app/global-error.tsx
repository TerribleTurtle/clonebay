"use client";

import { Inter, Rajdhani, JetBrains_Mono } from "next/font/google";
import { useEffect } from "react";
import { SystemErrorUI } from "../components/SystemErrorUI";
import { logger } from "../utils/logger";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  preload: false,
});

const rajdhani = Rajdhani({
  weight: ["700"],
  variable: "--font-rajdhani",
  subsets: ["latin"],
  preload: false,
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  preload: false,
});

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Record the error in the local diagnostic log (no remote telemetry)
    logger.error("Global Layout Error:", error);
  }, [error]);

  return (
    <html
      lang="en"
      className={`${inter.variable} ${rajdhani.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-eve-void text-zinc-50 font-sans">
        <main className="flex-1 w-full flex items-center justify-center p-4">
          <SystemErrorUI error={error} reset={reset} />
        </main>
      </body>
    </html>
  );
}
