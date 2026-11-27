import type { Metadata, Viewport } from "next";
import { Geist_Mono, Instrument_Serif, Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { SiteHeader } from "@/components/lychee/site-header";
import { SiteFooter } from "@/components/lychee/site-footer";
import { Ticker } from "@/components/markets/ticker";
import { SITE } from "@/config/site";

const serif = Instrument_Serif({ variable: "--font-instrument-serif", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });
const sans = Inter({ variable: "--font-inter", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: "Lychee — The fruit of chance", template: "%s · Lychee" },
  description: SITE.description,
  applicationName: "Lychee",
  openGraph: {
    type: "website",
    siteName: "Lychee",
    title: "Lychee — The fruit of chance",
    description: SITE.description,
  },
  twitter: { card: "summary_large_image", title: "Lychee — The fruit of chance", description: SITE.description },
};

export const viewport: Viewport = {
  themeColor: "#080909",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} ${mono.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60] focus:bg-fg focus:px-3 focus:py-2 focus:text-bg">
          Skip to content
        </a>
        <Providers>
          <SiteHeader />
          <Ticker />
          <main id="main" className="w-full min-w-0 flex-1">
            {children}
          </main>
          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}
