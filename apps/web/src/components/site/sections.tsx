import Link from "next/link";
import {
  ArrowRight,
  Check,
  Eye,
  IndianRupee,
  Languages,
  type LucideIcon,
  MessageCircle,
  Repeat,
  Scissors,
  ShoppingBag,
  Sparkles,
  Store,
  Video,
  Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Section({
  children,
  className,
  id,
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={className}>
      <div className="mx-auto max-w-6xl px-5 py-16 sm:px-6 sm:py-20 lg:py-24">{children}</div>
    </section>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  body,
  center,
}: {
  eyebrow?: string;
  title: string;
  body?: string;
  center?: boolean;
}) {
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      {eyebrow ? (
        <div className="text-primary text-xs font-semibold uppercase tracking-wider">{eyebrow}</div>
      ) : null}
      <h2 className="mt-2 text-pretty text-3xl font-semibold tracking-tight sm:text-4xl">
        {title}
      </h2>
      {body ? (
        <p className="text-muted-foreground mt-3 text-pretty text-base leading-relaxed sm:text-lg">
          {body}
        </p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ the loop */

const STEPS: { title: string; body: string }[] = [
  {
    title: "It learns your business",
    body: "Your services, your prices, the area you serve, how customers reach you. Not a generic profile — the things a post has to get right.",
  },
  {
    title: "It finds what is worth posting",
    body: "Formats and topics rising in your city, for your trade, scored against what you actually sell.",
  },
  {
    title: "It tells you what to post today",
    body: "A concrete idea with the hook, the service it features and why it was chosen. You approve, edit or reject it.",
  },
  {
    title: "It creates the content",
    body: "Built from your own photos and videos first, in English, Hindi or Hinglish, with a few seconds of AI video only where that helps.",
  },
  {
    title: "You publish it",
    body: "Download the reel, copy the caption and the tracked link, and post it. Nothing goes out without you.",
  },
  {
    title: "It tracks who came back",
    body: "Every tracked tap is recorded before the customer reaches WhatsApp, with a reference you can quote when they walk in.",
  },
  {
    title: "It shows what it earned",
    body: "Bookings and payments trace back to the post that brought them, so you can see which content paid for itself.",
  },
  {
    title: "It gets better at your business",
    body: "What earned money changes what gets recommended next. Your results, not someone else's benchmarks.",
  },
];

export function ProductLoop() {
  return (
    <Section id="how" className="border-border/60 border-t">
      <SectionHeading
        eyebrow="How it works"
        title="From what's trending to what made money"
        body="Eight steps, and you are in control of the two that matter — what gets made, and what gets posted."
      />
      <ol className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <div className="bg-primary/10 text-primary flex size-7 items-center justify-center rounded-lg text-[13px] font-semibold tabular-nums">
              {i + 1}
            </div>
            <h3 className="mt-3 text-[15px] font-semibold leading-snug">{s.title}</h3>
            <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{s.body}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/* ------------------------------------------------------- what makes it different */

export function Differentiation() {
  return (
    <Section className="border-border/60 bg-muted/40 border-t">
      <SectionHeading
        eyebrow="Why it is different"
        title="Most AI tools make content. This one decides what is worth making."
        body="A content generator hands you a video and stops there. The question a business actually has is which post to make, and whether the last one brought anyone in."
      />
      <div className="mt-10 grid gap-4 lg:grid-cols-2">
        <div className="bg-background rounded-2xl border p-6">
          <div className="text-muted-foreground text-xs font-semibold uppercase tracking-wider">
            A generic AI content tool
          </div>
          <ul className="mt-4 space-y-3 text-sm">
            {[
              "You decide what to post",
              "Generic script, generic footage",
              "You guess whether it worked",
              "Nothing changes next month",
            ].map((t) => (
              <li key={t} className="text-muted-foreground flex gap-2.5">
                <span className="text-muted-foreground/50 mt-2 size-1 shrink-0 rounded-full bg-current" />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="bg-background ring-primary/20 rounded-2xl border p-6 ring-1">
          <div className="text-primary text-xs font-semibold uppercase tracking-wider">
            GrowthOS
          </div>
          <ul className="mt-4 space-y-3 text-sm">
            {[
              "It tells you what to post today, and why",
              "Built from your own photos, services and prices",
              "Every tracked tap, booking and rupee traced to the post",
              "What earned money changes what it suggests next",
            ].map((t) => (
              <li key={t} className="flex gap-2.5 font-medium">
                <Check className="text-primary mt-0.5 size-4 shrink-0" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="text-muted-foreground mt-6 max-w-3xl text-sm leading-relaxed">
        <strong className="text-foreground font-semibold">On originality:</strong> GrowthOS learns
        the <em>pattern</em> that is working — a format, a hook shape, a topic — and writes an
        original execution for your business. It does not download someone else&apos;s video and
        repost it as yours.
      </p>
    </Section>
  );
}

/* ---------------------------------------------------------------- outcomes */

const OUTCOMES: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Sparkles,
    title: "Know what to post",
    body: "A specific idea each day, named against a real service at a real price, with the reason it was chosen in plain words.",
  },
  {
    icon: Wand2,
    title: "Create it faster",
    body: "Hooks, script, captions and the finished reel — your own footage first, premium AI video only where it earns its place.",
  },
  {
    icon: Languages,
    title: "Sound like you, in your language",
    body: "English, Hindi and Hinglish, written for the way your customers actually message you.",
  },
  {
    icon: MessageCircle,
    title: "Turn attention into enquiries",
    body: "Tracked links open WhatsApp with a reference you can quote, and the tap is recorded before they ever arrive.",
  },
  {
    icon: IndianRupee,
    title: "See what it earned",
    body: "Bookings and payments trace back to the post that brought them, in rupees, not impressions.",
  },
  {
    icon: Repeat,
    title: "Get better every month",
    body: "The content that produced customers shapes what gets recommended next — from your results, not a benchmark.",
  },
];

export function Outcomes() {
  return (
    <Section id="features" className="border-border/60 border-t">
      <SectionHeading eyebrow="What you get" title="Built around outcomes, not features" center />
      <div className="mt-10 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
        {OUTCOMES.map((o) => (
          <div key={o.title}>
            <div className="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-xl">
              <o.icon className="size-[18px]" />
            </div>
            <h3 className="mt-3.5 text-[15px] font-semibold">{o.title}</h3>
            <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{o.body}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ---------------------------------------------------------------- use cases */

/**
 * Vertical readiness, stated exactly as the product reports it (§17). Salon is the only one a
 * business can use today; the others are architecture, and saying otherwise would be the first
 * lie on the page.
 */
const VERTICALS = [
  {
    icon: Scissors,
    name: "Salons & beauty",
    state: "Pilot — open now",
    live: true,
    body: "Transformation reels, service menus and WhatsApp bookings. The trade the product was built around first.",
  },
  {
    icon: Store,
    name: "Restaurants & cafés",
    state: "Beta",
    live: false,
    body: "Menu-led content, ordering and reservation links. The whole loop runs; no restaurant has used it yet.",
  },
  {
    icon: ShoppingBag,
    name: "D2C & online stores",
    state: "Architecture ready",
    live: false,
    body: "Store-link attribution and product content are built and tested. Not yet run for a real business.",
  },
] as const;

export function UseCases() {
  return (
    <Section id="use-cases" className="border-border/60 bg-muted/40 border-t">
      <SectionHeading
        eyebrow="Who it's for"
        title="Businesses that get customers, not followers"
        body="A salon owner does not need reach. She needs the chair filled on Tuesday afternoon."
      />
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {VERTICALS.map((v) => (
          <div
            key={v.name}
            className={`bg-background rounded-2xl border p-6 ${v.live ? "ring-primary/20 ring-1" : ""}`}
          >
            <v.icon className={v.live ? "text-primary size-5" : "text-muted-foreground size-5"} />
            <h3 className="mt-3.5 font-semibold">{v.name}</h3>
            <span
              className={`mt-2 inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                v.live ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground border"
              }`}
            >
              {v.state}
            </span>
            <p className="text-muted-foreground mt-3 text-sm leading-relaxed">{v.body}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* -------------------------------------------------------------- salon journey */

export function SalonJourney() {
  const steps = [
    ["A format is rising", "Before / after transformation reels, in Hyderabad, this week."],
    [
      "GrowthOS suggests one",
      "A keratin before-and-after at ₹3,500, in Hinglish, booked on WhatsApp.",
    ],
    [
      "It uses your own work",
      "Your before and after photos, your prices, a few seconds of AI video for the hook.",
    ],
    [
      "You post it",
      "Download, caption, tracked link. Instagram publishing still needs Meta's approval, so you post it yourself.",
    ],
    ["A customer taps through", "The tap is recorded with a reference before WhatsApp even opens."],
    [
      "She books, and pays",
      "You mark the booking, and the payment when it arrives — Saturday, if that is when it arrives.",
    ],
    ["You see what it earned", "That reel, that customer, those rupees."],
  ] as const;

  return (
    <Section className="border-border/60 border-t">
      <SectionHeading
        eyebrow="A salon, start to finish"
        title="What one reel actually does"
        body="The first pilot vertical, from a rising format to money in the till."
      />
      <ol className="border-border/70 mt-10 space-y-0 border-l pl-6 sm:pl-8">
        {steps.map(([title, body], i) => (
          <li key={title} className="relative pb-7 last:pb-0">
            <span className="bg-primary absolute -left-[31px] top-1.5 size-2 rounded-full sm:-left-[39px]" />
            <h3 className="text-[15px] font-semibold">
              <span className="text-muted-foreground mr-2 tabular-nums">{i + 1}</span>
              {title}
            </h3>
            <p className="text-muted-foreground mt-1 text-sm leading-relaxed">{body}</p>
          </li>
        ))}
      </ol>
      <p className="text-muted-foreground mt-6 text-xs">
        Example journey. Figures are illustrative.
      </p>
    </Section>
  );
}

/* -------------------------------------------------------------------- trust */

export function Trust() {
  const points = [
    [
      "Nothing publishes itself",
      "Every piece of content waits for you. There is no autopilot that posts in your name.",
    ],
    [
      "You see the cost first",
      "Before a reel is made you are told what it will use. Nothing is spent by looking.",
    ],
    [
      "Numbers say where they came from",
      "If a figure was never measured, the screen says so instead of showing you a number.",
    ],
    [
      "Your photos, your services, your prices",
      "Content is built from what your business actually is, not from a stock library.",
    ],
  ] as const;

  return (
    <Section className="border-border/60 bg-muted/40 border-t">
      <SectionHeading eyebrow="How we keep it honest" title="Trust, before traction" center />
      {/*
        No logos, no testimonials, no counts, no ratings — there are no customers yet, and
        inventing proof is the one thing that would make everything else on this page unbelievable.
      */}
      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {points.map(([t, b]) => (
          <div key={t} className="bg-background rounded-2xl border p-6">
            <div className="flex items-center gap-2">
              <Eye className="text-primary size-4" />
              <h3 className="text-[15px] font-semibold">{t}</h3>
            </div>
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{b}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ---------------------------------------------------------------------- faq */

const FAQ = [
  [
    "Do I need to shoot videos?",
    "No. GrowthOS works from the photos and clips you already have — service photos, before-and-afters, your shopfront. The more you give it, the more the content looks like your business rather than a template.",
  ],
  [
    "Does it copy other people's videos?",
    "No. It learns the pattern that is working — a format, a hook shape, a topic — and writes an original execution for your business, using your services and your footage.",
  ],
  [
    "Can it post to Instagram automatically?",
    "Not yet. Automatic publishing needs Meta's approval, which we do not have. GrowthOS prepares the reel, the caption and the tracked link, and you post it. Tracking works exactly the same either way.",
  ],
  [
    "Does it work with WhatsApp?",
    "Yes, and this part is live today. Tracked links open WhatsApp with a reference you can quote when the customer walks in, and the tap is recorded before they arrive.",
  ],
  [
    "Does it work in Hindi and Hinglish?",
    "Yes. Content can be written in English, Hindi or Hinglish, in the way your customers actually message you.",
  ],
  [
    "How does it know a post made money?",
    "You share a tracked link with your post. When someone taps it, that is recorded. When they book and pay, you mark it, and GrowthOS traces the money back to the post that brought them. It reports this as attributed revenue under last-touch — an honest description, not a claim that the post caused the sale.",
  ],
  [
    "Do I need a website?",
    "No. WhatsApp is enough. If you do have a website or an online store, tracked links can point there instead.",
  ],
  [
    "Is AI video required?",
    "No. Most reels are built from your own footage. Premium AI video is used for a few seconds where it genuinely helps, and you see how much before anything is made.",
  ],
  [
    "Can my team use it?",
    "Yes. You can invite staff. They can keep the service menu and handle bookings without being able to change the number your customers are sent to, or your business profile.",
  ],
] as const;

export function Faq() {
  return (
    <Section id="faq" className="border-border/60 border-t">
      <SectionHeading title="Questions people ask" center />
      <div className="mx-auto mt-10 max-w-3xl divide-y">
        {FAQ.map(([q, a]) => (
          <details key={q} className="group py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium">
              {q}
              <span className="text-muted-foreground shrink-0 transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="text-muted-foreground mt-2.5 text-sm leading-relaxed">{a}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}

/* ---------------------------------------------------------------------- cta */

export function ClosingCta({ signedIn }: { signedIn: boolean }) {
  return (
    <Section className="border-border/60 border-t">
      <div className="bg-secondary text-secondary-foreground rounded-3xl px-6 py-14 text-center sm:px-12">
        <h2 className="text-pretty text-3xl font-semibold tracking-tight sm:text-4xl">
          Find out what your content is actually worth
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-pretty text-base opacity-80">
          GrowthOS is taking its first salons now. Set your business up in a few minutes and see
          what it suggests you post.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Button asChild size="lg" className="bg-background text-secondary hover:bg-background/90">
            <Link href={signedIn ? "/app" : "/signup"}>
              {signedIn ? "Open GrowthOS" : "Get started"} <ArrowRight />
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="ghost"
            className="text-secondary-foreground hover:bg-secondary-foreground/10 hover:text-secondary-foreground"
          >
            <Link href="/how-it-works">See how it works</Link>
          </Button>
        </div>
      </div>
    </Section>
  );
}

/**
 * The umbrella band (§31, §32).
 *
 * GrowthOS serves two audiences with one engine, and the honest way to say so is to let each
 * side state its own outcome in its own words rather than reaching for a sentence abstract
 * enough to cover both — "grow your presence" would describe neither a salon's bookings nor a
 * creator's followers.
 *
 * Business leads because it is what is shipping; Creator carries a Beta chip because it is, and
 * a visitor deciding today deserves to know which of the two is further along.
 */
export function AudienceSplit() {
  return (
    <Section id="audiences" className="border-t">
      <SectionHeading
        eyebrow="One engine, two outcomes"
        title="An AI organic growth engine"
        body="The same machinery finds what is worth posting, builds it from what you already have, and learns from what happened. What differs is the outcome it is aiming at."
        center
      />
      <div className="mx-auto mt-10 grid max-w-4xl gap-4 sm:grid-cols-2">
        <Link
          href="/for-businesses"
          data-testid="audience-business"
          className="bg-card hover:border-primary/40 group rounded-2xl border p-7 transition-colors"
        >
          <div className="flex items-center gap-2">
            <Store className="text-primary size-5" />
            <span className="text-xs font-semibold uppercase tracking-wider">For businesses</span>
          </div>
          <h3 className="mt-3 text-xl font-semibold tracking-tight">
            Turn content into customers and revenue
          </h3>
          <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
            Salons, cafés, studios and D2C brands. Every enquiry, booking and rupee traced back to
            the post that brought it in.
          </p>
          <span className="text-primary mt-4 inline-flex items-center gap-1 text-sm font-medium">
            See how it works for a business{" "}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        <Link
          href="/for-creators"
          data-testid="audience-creator"
          className="bg-card hover:border-primary/40 group rounded-2xl border p-7 transition-colors"
        >
          <div className="flex items-center gap-2">
            <Video className="text-primary size-5" />
            <span className="text-xs font-semibold uppercase tracking-wider">For creators</span>
            <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
              Beta
            </span>
          </div>
          <h3 className="mt-3 text-xl font-semibold tracking-tight">
            Know what to post and grow your audience
          </h3>
          <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
            Ideas that fit your niche, Reels built from your own footage, and a record of what your
            audience actually responded to.
          </p>
          <span className="text-primary mt-4 inline-flex items-center gap-1 text-sm font-medium">
            See how it works for a creator{" "}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      </div>
    </Section>
  );
}

/**
 * The product, in four frames (simplicity pass §11).
 *
 * A visitor should see what using GrowthOS is like before reading a word about how it works. This
 * is the same four steps the app itself walks: an idea arrives, you approve it, a reel comes back,
 * and the result is traced to it.
 *
 * Every number is invented and the strip says so once, plainly. A composition like this is exactly
 * where a product starts implying customer results it does not have.
 */
export function ProductDemo() {
  const frames = [
    {
      eyebrow: "Today",
      title: "Here's what I'd post today.",
      body: "“Keratin before & after — ₹3,500, booked on WhatsApp”",
      chip: "Reel · Hinglish",
      tone: "plain" as const,
    },
    {
      eyebrow: "You",
      title: "Create this",
      body: "One tap. Nothing is made until you say so.",
      chip: "Approved",
      tone: "primary" as const,
    },
    {
      eyebrow: "GrowthOS",
      title: "Your reel is ready",
      body: "Built from your own photos. Caption and hashtags written.",
      chip: "Download",
      tone: "plain" as const,
    },
    {
      eyebrow: "Later",
      title: "7 enquiries · ₹10,500",
      body: "Traced back to that post, not guessed.",
      chip: "3 bookings",
      tone: "success" as const,
    },
  ];
  return (
    <Section id="how" className="border-t">
      <SectionHeading
        eyebrow="What using it looks like"
        title="An idea in the morning. A reel by lunch."
        center
      />
      <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {frames.map((f, i) => (
          <div
            key={f.title}
            className={cn(
              "bg-card relative rounded-2xl border p-5",
              f.tone === "primary" && "border-primary/40 bg-primary/5",
              f.tone === "success" &&
                "border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20",
            )}
          >
            <div className="text-muted-foreground text-[11px] font-semibold uppercase tracking-wider">
              {f.eyebrow}
            </div>
            <p className="mt-2 font-semibold leading-snug">{f.title}</p>
            <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{f.body}</p>
            <span
              className={cn(
                "mt-4 inline-flex rounded-full px-2.5 py-1 text-xs font-medium",
                f.tone === "primary"
                  ? "bg-primary text-primary-foreground"
                  : f.tone === "success"
                    ? "bg-emerald-600 text-white"
                    : "bg-muted text-muted-foreground",
              )}
            >
              {f.chip}
            </span>
            <span className="text-muted-foreground/40 absolute right-4 top-4 text-xs font-semibold tabular-nums">
              {i + 1}
            </span>
          </div>
        ))}
      </div>
      <p className="text-muted-foreground mt-4 text-center text-xs">
        Illustrative example. Not a customer result.
      </p>
    </Section>
  );
}

/** Three steps, because there are three (simplicity pass §9). */
export function ThreeSteps() {
  const steps = [
    {
      title: "We find what is worth posting",
      body: "GrowthOS watches what is rising for your kind of business, in your city and your language, and turns it into a handful of ideas each week.",
    },
    {
      title: "You approve, we make it",
      body: "One tap. The hook, script, format, captions and CTA are written for you, built from your own photos and videos. Edit anything if you want to.",
    },
    {
      title: "You see what it brought in",
      body: "Post it and GrowthOS traces the enquiries, bookings and rupees back to it — so next week's ideas are based on what actually worked for you.",
    },
  ];
  return (
    <Section className="border-t">
      <SectionHeading eyebrow="How it works" title="Three steps, every week" center />
      <div className="mx-auto mt-10 grid max-w-5xl gap-5 md:grid-cols-3">
        {steps.map((s, i) => (
          <div key={s.title}>
            <div className="border-primary/30 text-primary flex size-9 items-center justify-center rounded-full border text-sm font-semibold tabular-nums">
              {i + 1}
            </div>
            <h3 className="mt-4 text-lg font-semibold tracking-tight">{s.title}</h3>
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{s.body}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

/** A short pricing pointer, not a table. The real page still owns the detail. */
export function PricingTeaser() {
  return (
    <Section className="border-t">
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Start free. Pay when it is worth paying for.
        </h2>
        <p className="text-muted-foreground mt-3 leading-relaxed">
          Finished content and premium AI video are counted separately, so you always know what a
          reel will use before it is made. No plan offers unlimited AI video — nobody can honestly
          promise that.
        </p>
        <Button asChild variant="outline" className="mt-6">
          <Link href="/pricing">See what a plan includes</Link>
        </Button>
      </div>
    </Section>
  );
}
