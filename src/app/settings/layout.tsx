import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Settings | Clone Bay (Unofficial)",
  description:
    "Configure local wallet alert thresholds and manage browser-stored EVE SSO data.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function SettingsLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
