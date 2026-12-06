import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Trust & Legal | Clone Bay (Unofficial)",
  description:
    "How to verify Clone Bay's browser-only architecture, PKCE EVE SSO flow, Content Security Policy, CCP legal notice, and local data wipe.",
  alternates: {
    canonical: "/trust/",
  },
};

export default function TrustLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
