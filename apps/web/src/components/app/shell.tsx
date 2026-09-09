"use client";
import { useRef, useState, type ReactNode } from "react";
import { useFocusTrap } from "@/lib/use-focus-trap";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Brain,
  Building2,
  CalendarDays,
  ChevronsUpDown,
  Coins,
  CreditCard,
  Flame,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  Plug,
  Rocket,
  Scissors,
  Settings,
  ShieldCheck,
  Sparkles,
  Swords,
  Users,
  UsersRound,
  Wand2,
  X,
  type LucideIcon,
} from "lucide-react";
import { signOut } from "next-auth/react";
import { cn } from "@/lib/utils";
import { verticalLabels } from "@/lib/vertical";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/misc";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Hint } from "@/components/ui/tooltip";

export interface ShellBrand {
  vertical?: string;
  /** BUSINESS or CREATOR. Decides which modules this workspace shows at all. */
  mode?: string;
  id: string;
  name: string;
  industry: string;
  city: string | null;
  organizationId: string;
  completeness: number;
}
export interface ShellOrg {
  id: string;
  name: string;
  role: string;
  plan: string;
  type: string;
}

/**
 * Grouped by what the owner is trying to do, and named in her words (§32).
 *
 * This was a flat list of twelve, several of them our names for our modules rather than hers:
 * "Blitz" is where ideas are, "Studio" is where content is, "Brand Brain" is her own business
 * profile, "Integrations" is which things are connected. A salon owner opening this for the first
 * time could not tell which four she needs daily and which eight she may never touch.
 *
 * The routes are unchanged — only the labels and the order they are presented in.
 */
type NavSection = { group: string; items: { href: string; label: string; icon: LucideIcon }[] };

const BRAND_NAV: NavSection[] = [
  {
    group: "Every day",
    items: [
      { href: "", label: "Home", icon: LayoutDashboard },
      { href: "/opportunities", label: "Ideas", icon: Sparkles },
      { href: "/studio", label: "Content", icon: Wand2 },
      { href: "/calendar", label: "Schedule", icon: CalendarDays },
    ],
  },
  {
    group: "Customers & money",
    items: [
      { href: "/leads", label: "Customers", icon: UsersRound },
      { href: "/revenue", label: "Revenue", icon: IndianRupee },
      { href: "/analytics", label: "Performance", icon: BarChart3 },
    ],
  },
  {
    group: "Your business",
    items: [
      { href: "/brain", label: "Business profile", icon: Brain },
      { href: "/setup", label: "__SETUP__", icon: Scissors },
      { href: "/integrations", label: "Connections", icon: Plug },
    ],
  },
  {
    group: "Explore",
    items: [
      { href: "/trends", label: "What's trending", icon: Flame },
      { href: "/competitors", label: "Others in your trade", icon: Swords },
    ],
  },
];

/**
 * Creator navigation (§36).
 *
 * Not the business list with items hidden: a creator has no customers, no revenue and nothing to
 * price, so those modules are absent rather than empty. Shared routes keep their paths — Ideas is
 * still /opportunities — because the pages behind them are the same pages, reading a different
 * mode. That is the whole point of one engine with two modes.
 */
const CREATOR_NAV: NavSection[] = [
  {
    group: "Every day",
    items: [
      { href: "", label: "Home", icon: LayoutDashboard },
      { href: "/opportunities", label: "Ideas", icon: Sparkles },
      { href: "/studio", label: "Content", icon: Wand2 },
      { href: "/calendar", label: "Schedule", icon: CalendarDays },
    ],
  },
  {
    group: "Your audience",
    items: [{ href: "/analytics", label: "Performance", icon: BarChart3 }],
  },
  {
    group: "Your channel",
    items: [
      { href: "/creator", label: "Creator profile", icon: Brain },
      { href: "/integrations", label: "Connections", icon: Plug },
    ],
  },
  {
    group: "Explore",
    items: [{ href: "/trends", label: "What's trending", icon: Flame }],
  },
];

function navFor(mode: string | undefined): NavSection[] {
  return mode === "CREATOR" ? CREATOR_NAV : BRAND_NAV;
}

const ORG_NAV = [
  { href: "/app/brands", label: "Brands", icon: Building2 },
  { href: "/app/team", label: "Team", icon: Users },
  { href: "/app/billing", label: "Billing & credits", icon: CreditCard },
  { href: "/app/settings", label: "Settings", icon: Settings },
];

export function AppShell({
  user,
  orgs,
  brands,
  credits,
  ai,
  children,
}: {
  user: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
    isSuperAdmin: boolean;
  };
  orgs: ShellOrg[];
  brands: ShellBrand[];
  credits: number;
  ai: { mode: string; llm: string };
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const drawerRef = useRef<HTMLElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);

  /**
   * Makes the mobile drawer behave like the modal it looks like (§35).
   *
   * It used to be a plain div: Escape did nothing, focus stayed on the page behind the overlay,
   * and a keyboard or switch-control user could tab straight into content hidden behind a black
   * scrim with no way back. The pilot user is described as phone-first, which is exactly where
   * this matters. The trap itself lives in one place so the public site cannot ship a worse copy.
   */
  useFocusTrap(open, drawerRef, menuButtonRef, () => setOpen(false));
  const brandMatch = pathname.match(/^\/app\/b\/([^/]+)/);
  const activeBrand = brandMatch ? brands.find((b) => b.id === brandMatch[1]) : undefined;
  const base = activeBrand ? `/app/b/${activeBrand.id}` : null;
  const org = orgs[0];

  const nav = (
    <nav className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4 text-sm">
      {activeBrand && base
        ? navFor(activeBrand.mode).map((section) => (
            <div key={section.group}>
              <div className="text-muted-foreground mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider">
                {section.group}
              </div>
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const label =
                    item.label === "__SETUP__"
                      ? verticalLabels(activeBrand?.vertical).setupLabel
                      : item.label;
                  const href = `${base}${item.href}`;
                  const active = item.href === "" ? pathname === base : pathname.startsWith(href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium transition-colors",
                          active
                            ? "bg-primary/10 text-primary"
                            : "text-foreground/80 hover:bg-accent hover:text-foreground",
                        )}
                      >
                        <item.icon className="size-4" /> {label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        : null}
      <div>
        <div className="text-muted-foreground mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider">
          Account
        </div>
        <ul className="space-y-0.5">
          {ORG_NAV.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium transition-colors",
                  pathname.startsWith(item.href)
                    ? "bg-primary/10 text-primary"
                    : "text-foreground/80 hover:bg-accent hover:text-foreground",
                )}
              >
                <item.icon className="size-4" /> {item.label}
              </Link>
            </li>
          ))}
          {user.isSuperAdmin ? (
            <li>
              <Link
                href="/admin/pilot"
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium transition-colors",
                  pathname.startsWith("/admin/pilot")
                    ? "bg-primary/10 text-primary"
                    : "text-foreground/80 hover:bg-accent hover:text-foreground",
                )}
              >
                <Rocket className="size-4" /> Pilot ops
              </Link>
            </li>
          ) : null}
          {user.isSuperAdmin ? (
            <li>
              <Link
                href="/admin"
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium transition-colors",
                  pathname.startsWith("/admin")
                    ? "bg-primary/10 text-primary"
                    : "text-foreground/80 hover:bg-accent hover:text-foreground",
                )}
              >
                <ShieldCheck className="size-4" /> Admin
              </Link>
            </li>
          ) : null}
        </ul>
      </div>
    </nav>
  );

  const brandSwitcher = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="bg-card hover:bg-accent flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm shadow-sm"
          data-testid="brand-switcher"
        >
          <span className="bg-primary text-primary-foreground flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs font-bold">
            {(activeBrand?.name ?? org?.name ?? "G").slice(0, 1)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">
              {activeBrand?.name ?? "Select a brand"}
            </span>
            <span className="text-muted-foreground block truncate text-[11px]">
              {/* A creator's industry is "other", which tells them nothing. Say what they are
                  instead. */}
              {activeBrand
                ? activeBrand.mode === "CREATOR"
                  ? `Creator · ${activeBrand.city ?? "India"}`
                  : `${activeBrand.industry} · ${activeBrand.city ?? "India"}`
                : org?.name}
            </span>
          </span>
          <ChevronsUpDown className="text-muted-foreground size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Brands</DropdownMenuLabel>
        {brands.map((b) => (
          <DropdownMenuItem
            key={b.id}
            onSelect={() => router.push(`/app/b/${b.id}`)}
            className={cn(b.id === activeBrand?.id && "bg-accent")}
          >
            <span className="bg-muted flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold">
              {b.name.slice(0, 1)}
            </span>
            <span className="truncate">{b.name}</span>
            <span className="text-muted-foreground ml-auto text-[10px]">{b.completeness}%</span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push("/app/brands/new")}>
          <Building2 /> Add a brand
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="bg-sidebar hidden w-64 shrink-0 flex-col border-r lg:flex">
        <div className="px-4 pb-2 pt-4">
          <Link href="/app" className="mb-3 flex items-center gap-2 px-1 font-semibold">
            <span className="bg-primary text-primary-foreground flex h-7 w-7 items-center justify-center rounded-lg">
              G
            </span>{" "}
            GrowthOS
          </Link>
          {brandSwitcher}
        </div>
        {nav}
        <div className="border-t p-3">
          <Link
            href="/app/billing"
            className="bg-muted flex items-center justify-between rounded-lg px-3 py-2 text-xs"
          >
            <span className="flex items-center gap-1.5 font-medium">
              <Coins className="size-3.5 text-amber-500" /> {credits.toLocaleString("en-IN")}{" "}
              credits
            </span>
            <span className="text-muted-foreground">{org?.plan}</span>
          </Link>
        </div>
      </aside>

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            data-testid="mobile-nav"
            className="bg-sidebar absolute inset-y-0 left-0 flex w-72 flex-col shadow-xl"
          >
            <div className="flex items-center justify-between px-4 py-3">
              <span className="font-semibold">GrowthOS</span>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                data-testid="close-mobile-nav"
              >
                <X />
              </Button>
            </div>
            <div className="px-3">{brandSwitcher}</div>
            {nav}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-background/80 sticky top-0 z-30 flex h-14 items-center gap-3 border-b px-4 backdrop-blur lg:px-6">
          <Button
            variant="ghost"
            size="icon-sm"
            className="lg:hidden"
            ref={menuButtonRef}
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            aria-expanded={open}
            data-testid="open-mobile-nav"
          >
            <Menu />
          </Button>
          <div className="text-muted-foreground min-w-0 flex-1 text-sm lg:hidden">
            {activeBrand?.name ?? org?.name}
          </div>
          <div className="hidden flex-1 lg:block" />
          <Hint
            label={`AI providers: ${ai.mode === "mock" ? "mock/demo mode (no API keys)" : ai.mode === "live" ? "live" : "partially live"} · LLM: ${ai.llm}`}
          >
            <span
              className={cn(
                "hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs sm:flex",
                ai.mode === "mock"
                  ? "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200"
                  : "border-emerald-300 bg-emerald-50 text-emerald-800",
              )}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />{" "}
              {ai.mode === "mock" ? "Demo mode" : ai.mode === "live" ? "Live AI" : "Partial AI"}
            </span>
          </Hint>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 rounded-full" data-testid="user-menu">
                <Avatar name={user.name ?? user.email} src={user.image} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="font-normal">
                <div className="text-foreground text-sm font-medium">{user.name}</div>
                <div className="truncate text-xs">{user.email}</div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => router.push("/app/settings")}>
                <Settings /> Settings
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => signOut({ callbackUrl: "/" })}>
                <LogOut /> Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <main className="flex-1 px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
