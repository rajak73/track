import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "GrowthOS — India Social Growth OS", template: "%s · GrowthOS" },
  description:
    "Tell a business what it should post today, generate it, publish it, and show which content actually generated customers and revenue.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#5b21b6" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
        <Toaster position="top-right" richColors closeButton />
      </body>
    </html>
  );
}
