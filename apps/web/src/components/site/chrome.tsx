import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteMobileNav } from "./mobile-nav";

/**
 * Public-site chrome (§29, §31).
 *
 * Five destinations, not twelve. GrowthOS now serves two audiences, and the first thing a visitor
 * has to do is work out which one they are — so those two pages come first, before the argument
 * and the price. "Who it's for" moved onto the business page, where the trade list belongs.
 */
export const NAV: { href: string; label: string }[] = [
  { href: "/for-businesses", label: "For businesses" },
  { href: "/for-creators", label: "For creators" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/#faq", label: "Questions" },
];

export function SiteLogo({ className }: { className?: string }) {
  return (
    <Link href="/" className={`flex items-center gap-2.5 font-semibold ${className ?? ""}`}>
      <span className="bg-foreground text-background flex size-7 items-center justify-center rounded-[9px] text-[13px] font-bold tracking-tight">
        G
      </span>
      <span className="text-[15px] tracking-tight">GrowthOS</span>
    </Link>
  );
}

export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="border-border/60 bg-background/80 sticky top-0 z-40 border-b backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-6">
        <SiteLogo />

        <nav className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="text-muted-foreground hover:text-foreground rounded-md px-3 py-2 text-sm font-medium transition-colors"
            >
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {signedIn ? (
            <Button asChild size="sm">
              <Link href="/app">
                Open GrowthOS <ArrowRight />
              </Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                <Link href="/login">Log in</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/signup">Get started</Link>
              </Button>
            </>
          )}
          <SiteMobileNav items={[...NAV]} signedIn={signedIn} />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-border/60 border-t">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <SiteLogo />
            <p className="text-muted-foreground mt-3 max-w-xs text-sm leading-relaxed">
              An organic revenue engine for Indian businesses. Know what to post, create it from
              your own work, and see what it earned.
            </p>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider">Product</h3>
            <ul className="text-muted-foreground mt-3 space-y-2 text-sm">
              <li>
                <Link href="/how-it-works" className="hover:text-foreground">
                  How it works
                </Link>
              </li>
              <li>
                <Link href="/#use-cases" className="hover:text-foreground">
                  Who it&apos;s for
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="hover:text-foreground">
                  Pricing
                </Link>
              </li>
              <li>
                <Link href="/#faq" className="hover:text-foreground">
                  Questions
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider">Account</h3>
            <ul className="text-muted-foreground mt-3 space-y-2 text-sm">
              <li>
                <Link href="/login" className="hover:text-foreground">
                  Log in
                </Link>
              </li>
              <li>
                <Link href="/signup" className="hover:text-foreground">
                  Get started
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/*
          No social links, no press page, no policy links — none of those exist yet, and a footer
          full of dead ends is worse than a short one. They go here when they are real.
        */}
        <div className="text-muted-foreground border-border/60 mt-10 flex flex-col gap-2 border-t pt-6 text-xs sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} GrowthOS · Built in India</span>
          <span>AI-assisted content is labelled. Nothing is published without your approval.</span>
        </div>
      </div>
    </footer>
  );
}
