import type { Metadata, Viewport } from "next";
import { Inter, Noto_Sans_Devanagari } from "next/font/google";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

/**
 * Two families, one voice.
 *
 * `system-ui` was doing the work before, which means the product looked like a different product
 * on every device an Indian salon owner might actually use — SF on a Mac, Roboto on Android,
 * Segoe on Windows. Inter is the constant. Noto Sans Devanagari carries the Hindi and Hinglish
 * that this product is largely written in, and it is loaded as a *fallback family* rather than a
 * separate class so mixed Hinglish strings resolve per-glyph without anyone tagging a language.
 *
 * next/font self-hosts both at build time: no request to Google at runtime, nothing for a slow
 * Indian mobile connection to block on, and no third party told who is reading the page.
 */
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  display: "swap",
  weight: ["400", "500", "600", "700"],
  variable: "--font-devanagari",
});

const DESCRIPTION =
  "GrowthOS tells an Indian business what to post today, creates it from their own photos and services, and tracks which post brought the enquiry, the booking and the rupees.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: {
    default: "GrowthOS — know what to post, and what it earned",
    template: "%s · GrowthOS",
  },
  description: DESCRIPTION,
  applicationName: "GrowthOS",
  openGraph: {
    type: "website",
    siteName: "GrowthOS",
    title: "GrowthOS — know what to post, and what it earned",
    description: DESCRIPTION,
    locale: "en_IN",
  },
  twitter: {
    card: "summary_large_image",
    title: "GrowthOS — know what to post, and what it earned",
    description: DESCRIPTION,
  },
  // The marketing pages want to be found. Everything behind a login does not.
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#111114" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${devanagari.variable}`}>
      <body className="min-h-screen antialiased">
        <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
        <Toaster position="top-right" richColors closeButton />
      </body>
    </html>
  );
}
