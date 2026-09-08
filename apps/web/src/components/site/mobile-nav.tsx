"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFocusTrap } from "@/lib/use-focus-trap";

/**
 * The public site's mobile navigation.
 *
 * Uses the same focus trap as the app shell rather than a second, worse implementation: Escape
 * closes it, Tab cannot reach the page behind the scrim, and focus returns to the button that
 * opened it.
 */
export function SiteMobileNav({
  items,
  signedIn,
}: {
  items: { href: string; label: string }[];
  signedIn: boolean;
}) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  useFocusTrap(open, panelRef, buttonRef, () => setOpen(false));

  return (
    <>
      <Button
        ref={buttonRef}
        variant="ghost"
        size="icon-sm"
        className="md:hidden"
        aria-label="Open menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        data-testid="site-menu"
      >
        <Menu />
      </Button>
      {open ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            className="absolute inset-0 bg-black/40"
            aria-label="Close menu"
            tabIndex={-1}
            onClick={() => setOpen(false)}
          />
          <nav
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Site navigation"
            className="bg-background absolute inset-y-0 right-0 flex w-[290px] max-w-[85vw] flex-col p-5 shadow-xl"
          >
            <div className="flex justify-end">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Close menu"
                onClick={() => setOpen(false)}
              >
                <X />
              </Button>
            </div>
            <div className="mt-4 flex flex-col gap-1">
              {items.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  onClick={() => setOpen(false)}
                  className="hover:bg-accent rounded-lg px-3 py-3 text-base font-medium"
                >
                  {n.label}
                </Link>
              ))}
              <Link
                href={signedIn ? "/app" : "/login"}
                onClick={() => setOpen(false)}
                className="hover:bg-accent rounded-lg px-3 py-3 text-base font-medium"
              >
                {signedIn ? "Open GrowthOS" : "Log in"}
              </Link>
            </div>
          </nav>
        </div>
      ) : null}
    </>
  );
}
