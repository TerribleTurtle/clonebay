import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Diagnostic Terminal | Clone Bay (Unofficial)",
  description: "Local browser diagnostic logs for Clone Bay.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function DebugLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
